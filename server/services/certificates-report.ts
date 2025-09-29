import PDFDocument from "pdfkit";
import path from "path";
import fs from "fs";

export async function generateCertificatesReport(certificates: any[]) {
  // Create PDF in landscape orientation with smaller margins
  const doc = new PDFDocument({ 
    margin: 30,
    layout: 'landscape'
  });

  // Define company logo path
  let companyLogoPath = null;
  
  // Try to get company logo for the first certificate's company if available
  if (certificates.length > 0 && certificates[0].companyId) {
    try {
      const companyId = certificates[0].companyId;
      
      // First, try to find in the database
      if (companyId === 2) {
        // CD Smith has a known logo
        companyLogoPath = path.join(process.cwd(), 'uploads', 'logo-1738428326140-512759080.jpeg');
        console.log('Using CD Smith logo:', companyLogoPath);
      } else {
        // Check if there's a folder for company logos
        const logoDir = path.join(process.cwd(), 'uploads', 'company-logos');
        if (fs.existsSync(logoDir)) {
          const files = fs.readdirSync(logoDir);
          const companyLogoFile = files.find(file => file.startsWith(`company-${companyId}-`));
          if (companyLogoFile) {
            companyLogoPath = path.join(logoDir, companyLogoFile);
          }
        }
      }
    } catch (error) {
      console.error('Error finding company logo:', error);
    }
  }
  
  // Add company logo to the top left if available (smaller)
  try {
    if (companyLogoPath && fs.existsSync(companyLogoPath)) {
      const companyLogoWidth = 80; // Reduced size
      doc.image(companyLogoPath, 30, 20, { 
        width: companyLogoWidth
      });
    }
  } catch (error) {
    console.error('Error adding company logo to report:', error);
  }

  // Add Anytime Safety Services logo to the top right (smaller)
  try {
    // Try to use the specific logo file first
    let safetyLogoPath = path.join(process.cwd(), 'uploads', 'anytime-safety-logo.png');

    // If the specific file doesn't exist, use any available logo in the uploads directory
    if (!fs.existsSync(safetyLogoPath)) {
      const uploadDir = path.join(process.cwd(), 'uploads');
      const files = fs.readdirSync(uploadDir);

      // Filter for image files
      const imageFiles = files.filter(file => 
        file.endsWith('.png') || file.endsWith('.jpg') || file.endsWith('.jpeg'));

      if (imageFiles.length > 0) {
        // Use the first image file found
        safetyLogoPath = path.join(uploadDir, imageFiles[0]);
        console.log('Using alternative logo:', safetyLogoPath);
      }
    }

    if (fs.existsSync(safetyLogoPath)) {
      const safetyLogoWidth = 80; // Reduced size
      const rightX = doc.page.width - safetyLogoWidth - 30; // 30 is margin
      doc.image(safetyLogoPath, rightX, 20, { 
        width: safetyLogoWidth
      });
    }
  } catch (error) {
    console.error('Error adding Anytime Safety logo to report:', error);
  }

  // Title with smaller font and less spacing (with increased vertical position)
  doc.fontSize(12)
    .text('Certificates Report', doc.page.width / 2 - 60, 50, { 
      width: 120,
      align: 'center' 
    });

  if (certificates.length > 0) {
    // Table header with compact spacing
    const startX = 30;
    const startY = 80; // Fixed starting position
    const rowHeight = 12; // Smaller row height
    // Adjusted widths for better fit - give more space to certificate type
    const columnWidths = [50, 75, 130, 45, 40, 40, 65, 95]; 
    
    // Draw headers with smaller font - emphasize Training Session
    doc.font('Helvetica-Bold').fontSize(8);
    const headers = [
      'Emp ID',
      'Employee Name',
      'Certificate Type',
      'Status',
      'Issued',
      'Expiry',
      'Organization',
      'TRAINING SESSION' // Use all-caps to emphasize
    ];

    headers.forEach((header, i) => {
      let xPos = startX;
      for (let j = 0; j < i; j++) {
        xPos += columnWidths[j];
      }
      doc.text(header, xPos, startY, { 
        width: columnWidths[i], 
        align: 'left',
        ellipsis: true
      });
    });

    // Draw a horizontal line under headers
    const headerLineY = startY + rowHeight;
    doc.moveTo(startX, headerLineY).lineTo(startX + columnWidths.reduce((a,b) => a+b, 0), headerLineY).stroke();

    // Switch to regular font for content
    doc.font('Helvetica').fontSize(8);

    // Table content with proper row positioning
    let currentY = headerLineY + 5; // Start after headers
    const pageHeight = doc.page.height;
    const bottomMargin = 50;
    
    certificates.forEach((cert, index) => {
      // Check if we need a new page BEFORE adding content
      if (currentY + rowHeight > pageHeight - bottomMargin) {
        doc.addPage({ layout: 'landscape', margin: 30 });
        currentY = 50; // Reset to top of new page
        
        // Redraw headers on new page
        doc.font('Helvetica-Bold').fontSize(8);
        headers.forEach((header, i) => {
          let headerX = startX;
          for (let j = 0; j < i; j++) {
            headerX += columnWidths[j];
          }
          doc.text(header, headerX, currentY, { 
            width: columnWidths[i], 
            align: 'left',
            ellipsis: true
          });
        });
        
        // Draw header line
        doc.moveTo(startX, currentY + 15).lineTo(startX + columnWidths.reduce((a,b) => a+b, 0), currentY + 15).stroke();
        currentY += 25; // Move past headers
        doc.font('Helvetica').fontSize(8);
      }
      
      // Calculate column positions for this row
      let currentX = startX;

      // Add all text for this row without using PDFKit's automatic positioning
      const rowData = [
        cert.employeeNumber ? `#${cert.employeeNumber}` : 'N/A',
        cert.firstName && cert.lastName ? `${cert.firstName} ${cert.lastName}` : cert.username,
        cert.offeringName || 'N/A',
        cert.status || 'N/A',
        cert.issuedDate 
          ? new Date(cert.issuedDate).toLocaleDateString('en-US', { 
              year: '2-digit', 
              month: 'numeric', 
              day: 'numeric' 
            })
          : 'N/A',
        cert.expiryDate
          ? new Date(cert.expiryDate).toLocaleDateString('en-US', {
              year: '2-digit',
              month: 'numeric',
              day: 'numeric'
            })
          : 'N/A',
        cert.issuingOrganization || 'N/A',
        cert.trainingSessionName || 'N/A'
      ];

      // Calculate proper height for long certificate names
      const certName = rowData[2]; // Certificate name is at index 2
      let actualRowHeight = rowHeight;
      
      // If certificate name is long, increase row height
      if (certName.length > 20) {
        actualRowHeight = rowHeight + Math.ceil((certName.length - 20) / 15) * 8;
      }

      // Add each column of data
      let xPos = currentX;
      rowData.forEach((data, colIndex) => {
        let displayText = data.toString();
        
        // Don't truncate certificate names - let them wrap naturally
        if (colIndex !== 2 && displayText.length > 18) {
          displayText = displayText.substring(0, 15) + '...';
        }
        
        doc.text(displayText, xPos, currentY, {
          width: columnWidths[colIndex] - 3,
          height: actualRowHeight,
          align: 'left',
          lineBreak: true,
          ellipsis: false
        });
        xPos += columnWidths[colIndex];
      });

      // Move to next row with proper spacing
      currentY += actualRowHeight + 3;

      // Check if we need a new page
      if (currentY > doc.page.height - 100) {
        doc.addPage();
        currentY = 50;
        
        // Redraw headers on new page
        doc.font('Helvetica-Bold').fontSize(8);
        let headerX = startX;
        headers.forEach((header, index) => {
          doc.text(header, headerX, currentY, {
            width: columnWidths[index],
            align: 'left'
          });
          headerX += columnWidths[index];
        });
        currentY += 15;
        doc.font('Helvetica').fontSize(7);
      }
    });

    // Calculate total content height to make sure we don't add an extra page just for the footer
    // After all content is added, add footer to the first page
    doc.fontSize(7)
      .text(
        `Report generated on ${new Date().toLocaleDateString()}`,
        30,
        doc.page.height - 60,
        { 
          align: 'right',
          width: doc.page.width - 100 // Account for margins
        }
      );
  } else {
    // If no certificates found, just show the message
    doc.text('No certificates found.');
    
    // Add footer using try-catch for error handling
    try {
      // Add footer at the bottom of the page
      const range = doc.bufferedPageRange();
      
      // For empty reports, we should still have at least one page
      if (range && range.count > 0) {
        // We need to use a 0-based index for the page
        doc.switchToPage(0);
        doc.fontSize(7)
          .text(
            `Report generated on ${new Date().toLocaleDateString()}`,
            30,
            doc.page.height - 30,
            { align: 'right' }
          );
      } else {
        // Fallback if no pages found
        doc.fontSize(7)
          .text(
            `Report generated on ${new Date().toLocaleDateString()}`,
            30,
            doc.page.height - 30,
            { align: 'right' }
          );
      }
    } catch (error) {
      console.error("Error while adding footer to empty report:", error);
      
      // Simplest fallback, just add the footer at the current position
      doc.fontSize(7)
        .text(
          `Report generated on ${new Date().toLocaleDateString()}`,
          30,
          doc.page.height - 30,
          { align: 'right' }
        );
    }
  }

  return doc;
}