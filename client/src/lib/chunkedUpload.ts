// Chunked video upload utility for faster, more reliable uploads
export interface ChunkUploadOptions {
  file: File;
  chunkSize?: number;
  maxConcurrentUploads?: number;
  onProgress?: (progress: number) => void;
  onChunkProgress?: (chunkIndex: number, chunkProgress: number) => void;
}

export interface ChunkUploadResult {
  success: boolean;
  videoPath?: string;
  originalName?: string;
  error?: string;
}

export interface UploadInitResponse {
  success: boolean;
  uploadId: string;
  sanitizedFileName: string;
  error?: string;
}

export class ChunkedUploader {
  private static readonly DEFAULT_CHUNK_SIZE = 10 * 1024 * 1024; // 10MB
  private static readonly DEFAULT_MAX_CONCURRENT = 3; // 3 parallel uploads

  static async uploadVideo(options: ChunkUploadOptions): Promise<ChunkUploadResult> {
    const {
      file,
      chunkSize = this.DEFAULT_CHUNK_SIZE,
      maxConcurrentUploads = this.DEFAULT_MAX_CONCURRENT,
      onProgress,
      onChunkProgress
    } = options;

    try {
      console.log(`Starting chunked upload for ${file.name} (${file.size} bytes)`);
      
      // Calculate chunks
      const totalChunks = Math.ceil(file.size / chunkSize);
      
      console.log(`Upload will use ${totalChunks} chunks of ${chunkSize} bytes each`);
      
      // Initialize upload session with server-generated uploadId
      const initResponse = await this.initializeUpload(file.name, totalChunks, file.size);
      if (!initResponse.success) {
        throw new Error(initResponse.error || 'Failed to initialize upload');
      }
      
      const { uploadId, sanitizedFileName } = initResponse;
      console.log(`Upload initialized with ID: ${uploadId}, sanitized name: ${sanitizedFileName}`);
      
      // Create chunk upload tasks
      const chunkTasks: Promise<void>[] = [];
      const completedChunks = new Set<number>();
      let lastResult: any = null;
      
      // Upload chunks with concurrency control
      for (let start = 0; start < totalChunks; start += maxConcurrentUploads) {
        const end = Math.min(start + maxConcurrentUploads, totalChunks);
        const batch: Promise<void>[] = [];
        
        for (let i = start; i < end; i++) {
          const chunkStart = i * chunkSize;
          const chunkEnd = Math.min(chunkStart + chunkSize, file.size);
          const chunk = file.slice(chunkStart, chunkEnd);
          
          const chunkTask = this.uploadChunk({
            chunk,
            chunkIndex: i,
            uploadId,
            onChunkProgress: (progress) => {
              onChunkProgress?.(i, progress);
              
              // Update overall progress
              if (onProgress) {
                const overallProgress = (completedChunks.size / totalChunks) * 100;
                onProgress(overallProgress);
              }
            }
          });
          
          chunkTask.then((result) => {
            completedChunks.add(i);
            if (result.complete) {
              lastResult = result;
            }
            
            // Update progress
            if (onProgress) {
              const overallProgress = (completedChunks.size / totalChunks) * 100;
              onProgress(overallProgress);
            }
          });
          
          batch.push(chunkTask);
        }
        
        // Wait for this batch to complete before starting the next
        await Promise.all(batch);
      }
      
      // Wait for all chunks
      await Promise.all(chunkTasks);
      
      if (lastResult && lastResult.complete) {
        console.log("Chunked upload completed successfully");
        return {
          success: true,
          videoPath: lastResult.videoPath,
          originalName: sanitizedFileName
        };
      } else {
        throw new Error("Upload completed but final result not received");
      }
      
    } catch (error: any) {
      console.error("Chunked upload failed:", error);
      return {
        success: false,
        error: error.message || "Upload failed"
      };
    }
  }

  /**
   * Initialize upload session with server
   */
  private static async initializeUpload(originalFileName: string, totalChunks: number, fileSize: number): Promise<UploadInitResponse> {
    const response = await fetch('/api/lms/upload-video-init', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify({
        originalFileName,
        totalChunks,
        fileSize
      })
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({ error: 'Network error' }));
      return {
        success: false,
        error: errorData.error || `HTTP ${response.status}`,
        uploadId: '',
        sanitizedFileName: ''
      };
    }

    return await response.json();
  }

  private static async uploadChunk({
    chunk,
    chunkIndex,
    uploadId,
    onChunkProgress
  }: {
    chunk: Blob;
    chunkIndex: number;
    uploadId: string;
    onChunkProgress?: (progress: number) => void;
  }): Promise<any> {
    
    const formData = new FormData();
    formData.append("chunk", chunk);
    formData.append("chunkIndex", chunkIndex.toString());
    formData.append("uploadId", uploadId);

    console.log(`Uploading chunk ${chunkIndex} (${chunk.size} bytes)`);

    const xhr = new XMLHttpRequest();
    
    return new Promise((resolve, reject) => {
      // Track upload progress for this chunk
      xhr.upload.addEventListener('progress', (event) => {
        if (event.lengthComputable) {
          const progress = (event.loaded / event.total) * 100;
          onChunkProgress?.(progress);
        }
      });

      xhr.addEventListener('load', () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          try {
            const response = JSON.parse(xhr.responseText);
            console.log(`Chunk ${chunkIndex} uploaded successfully:`, response);
            resolve(response);
          } catch (e) {
            reject(new Error('Invalid response from server'));
          }
        } else {
          reject(new Error(`Chunk ${chunkIndex} upload failed: ${xhr.status} ${xhr.statusText}`));
        }
      });

      xhr.addEventListener('error', () => {
        reject(new Error(`Network error uploading chunk ${chunkIndex}`));
      });

      xhr.addEventListener('timeout', () => {
        reject(new Error(`Timeout uploading chunk ${chunkIndex}`));
      });

      xhr.open('POST', '/api/lms/upload-video-chunk');
      xhr.withCredentials = true;
      xhr.timeout = 60000; // 60 second timeout per chunk
      xhr.send(formData);
    });
  }
}