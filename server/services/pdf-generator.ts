import PDFDocument from "pdfkit";
import path from "path";
import fs from "fs";

export async function generateTrainingReport(trainingSession: any, companyLogoPath?: string) {
  // Create PDF document
  const doc = new PDFDocument({ 
    margin: 50,
    size: 'letter'
  });

  // Define constants for logo display
  const logoWidth = 120;
  const logoHeight = 45; 
  const yPosition = 30; // Starting Y position
  const leftMargin = 50;
  const rightMargin = 50;
  const rightX = doc.page.width - logoWidth - rightMargin;

  // Add company logo to the top left if available
  try {
    if (companyLogoPath && fs.existsSync(companyLogoPath)) {
      // Get image dimensions to calculate aspect ratio
      const image = doc.openImage(companyLogoPath);
      const aspectRatio = image.width / image.height;
      const adjustedHeight = logoWidth / aspectRatio;

      // Calculate vertical offset to center the logo vertically
      const verticalOffset = (logoHeight - adjustedHeight) / 2;

      doc.image(companyLogoPath, leftMargin, yPosition + verticalOffset, { 
        width: logoWidth,
        height: adjustedHeight 
      });
    }
  } catch (error) {
    console.error('Error adding company logo to report:', error);
  }

  // Add Anytime Safety Services logo to the top right
  // Add more space at the top of the page
  doc.moveDown(1.5);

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
      // Get image dimensions to calculate aspect ratio
      const image = doc.openImage(safetyLogoPath);
      const aspectRatio = image.width / image.height;
      const adjustedHeight = logoWidth / aspectRatio;

      // Calculate vertical offset to center the logo vertically
      const verticalOffset = (logoHeight - adjustedHeight) / 2;

      doc.image(safetyLogoPath, rightX, yPosition + verticalOffset, { 
        width: logoWidth,
        height: adjustedHeight 
      });
    }
  } catch (error) {
    console.error('Error adding Anytime Safety logo to report:', error);
  }

  doc.moveDown(5); // Add space after logos for the title

  // Add training title without blue background
  doc.fontSize(16)
     .font('Helvetica-Bold')
     .fillColor('black')
     .text(`TRAINING SESSION: ${trainingSession.name.toUpperCase()}`, 
           50, 
           doc.y, 
           { align: "center", width: doc.page.width - 100 });
  
  doc.fillColor('black'); // Reset to black
  doc.moveDown(1.5);

  // Basic info in a more structured format
  const leftColumnX = 50;
  const rightColumnX = doc.page.width / 2;
  const rowStart = doc.y
  
  doc.fontSize(12)
     .font('Helvetica-Bold')
     .text('Training Details:', leftColumnX, doc.y);
  
  doc.font('Helvetica')
     .text(`Trainer: ${trainingSession.trainerName}`, leftColumnX, doc.y + 5)
     .text(`Location: ${trainingSession.location}`, leftColumnX, doc.y + 5)
     .text(`Date: ${new Date(trainingSession.sessionDate).toLocaleDateString()}`, leftColumnX, doc.y + 5);
  
  // Add additional info if available
  if (trainingSession.type || trainingSession.status) {
    doc//.moveUp(5) // Move back up to align with other column
       .font('Helvetica-Bold')
       .text('Session Info:', rightColumnX, rowStart);
    
    doc.font('Helvetica');
    
    if (trainingSession.type) {
      doc.text(`Type: ${trainingSession.type === 'virtual' ? 'Virtual' : 'In-Person'}`, 
             rightColumnX, doc.y + 5);
    }
    
    if (trainingSession.status) {
      doc.text(`Status: ${trainingSession.status.replace('_', ' ')}`, 
             rightColumnX, doc.y + 5);
    }
    
    if (trainingSession.maxParticipants) {
      doc.text(`Max Participants: ${trainingSession.maxParticipants}`, 
             rightColumnX, doc.y + 5);
    }
  }
  
  doc.moveDown(2);

  // Enrolled participants section without blue styling
  doc.fontSize(14)
     .font('Helvetica-Bold')
     .fillColor('black')
     .text("ENROLLED PARTICIPANTS", 
           50,
           doc.y,
           { align: "center", width: doc.page.width - 100 });
           
  doc.fillColor('black')
     .font('Helvetica')
     .moveDown();

  // Table header
  const startX = 50;
  let startY = doc.y;
  const rowHeight = 25; // Increased row height for better readability
  const colWidth = (doc.page.width - 100) / 3;

  doc.fontSize(12);
  
  // Draw header borders without blue background
  //doc.fillColor('black')
   //  .rect(startX, startY, colWidth * 3, rowHeight)
   //  .stroke();
  
  // Add header titles with better positioning and black text
  doc.fillColor('black')
     .font('Helvetica-Bold');
     
  ["Employee Number", "Name", "Status"].forEach((header, i) => {
     // Vertical lines between headers
     if (i > 0) {
        doc.moveTo(startX + i * colWidth, startY)
           .lineTo(startX + i * colWidth, startY + rowHeight)
           .stroke();
     }
     // Center the text vertically in the header cell
     doc.text(header, 
              startX + i * colWidth + 5, 
              startY + (rowHeight / 2) - 6, // Center text vertically
              { width: colWidth - 10 }); // Prevent text overflow
  });
  
  // Reset to black text for table content
  doc.fillColor('black')
     .font('Helvetica');

  startY = doc.y;

  // Create a complete grid for the table with consistent border lines
  
  // First - draw the top line of the header
  doc.moveTo(startX, startY - rowHeight)
     .lineTo(startX + colWidth * 3, startY - rowHeight)
     .lineWidth(0.5)
     .stroke();

  // Draw vertical lines - including left, column dividers, and right border
  [
     startX,
     startX + colWidth,
     startX + 2 * colWidth,
     startX + 3 * colWidth,
  ].forEach((x) => {
     doc.moveTo(x, startY - rowHeight)
        .lineTo(x, startY + trainingSession.enrollments.length * rowHeight)
        .lineWidth(0.5)
        .stroke();
  });

  // Table rows with horizontal lines
  trainingSession.enrollments.forEach((enrollment: any, index: number) => {
     const y = startY + index * rowHeight;

     // Draw horizontal line for each row
     doc.moveTo(startX, y)
        .lineTo(startX + colWidth * 3, y)
        .lineWidth(0.5)
        .stroke();

     // Add employee number - properly centered vertically in the cell
     doc.text(
       enrollment.employeeNumber || "N/A", 
       startX + 5, 
       y + (rowHeight / 2) - 6, // Center text vertically
       { width: colWidth - 10 }
     );
     
     // Format name properly using firstName and lastName
     const fullName = enrollment.firstName && enrollment.lastName 
       ? `${enrollment.firstName} ${enrollment.lastName}`
       : enrollment.firstName || enrollment.lastName || enrollment.username || "N/A";
     doc.text(
       fullName, 
       startX + colWidth + 5, 
       y + (rowHeight / 2) - 6, // Center text vertically
       { width: colWidth - 10 }
     );
     
     // Show enrollment status
     const status = enrollment.status || "Enrolled";
     doc.text(
       status, 
       startX + 2 * colWidth + 5, 
       y + (rowHeight / 2) - 6, // Center text vertically
       { width: colWidth - 10 }
     );

     if(index === trainingSession.enrollments.length - 1)
         // Draw horizontal line for each row
         doc.moveTo(startX, startY + (index + 1) * rowHeight)
            .lineTo(startX + colWidth * 3, startY + (index + 1) * rowHeight)
            .lineWidth(0.5)
            .stroke();
  });
   
  // Add signature space at the bottom of the page
  doc.moveDown(3);
  
  // Add section title without background color
  doc.fontSize(14)
     .font('Helvetica-Bold')
     .fillColor('black')
     .text("ATTENDANCE VERIFICATION", 
           50, 
           doc.y, 
           { align: "center", width: doc.page.width - 100 });
           
  doc.fillColor('black')
     .font('Helvetica')
     .moveDown(1);
  
  // Add instructor verification text
  doc.fontSize(10)
     .font('Helvetica')
     .text("I certify that the individuals listed above have attended and completed the training session as documented below.", 
            50, doc.y, { width: doc.page.width - 100 });
            
  doc.moveDown(1);
  
  // Add trainer signature line
  doc.fontSize(11)
     .font('Helvetica-Bold')
     .text("Trainer Signature:", 50, doc.y + 10);
  
   doc.moveTo(180, doc.y)
     .lineTo(350, doc.y)
     .stroke();

   // Add date line (right aligned)
   doc.fontSize(11)
      .font('Helvetica-Bold')
      .text("Date:", 400, doc.y - 10);

  doc.moveTo(440, doc.y - 3)
     .lineTo(550, doc.y - 3)
     .stroke();
     
  doc.moveDown(2);
  
  // Add participant signature section title without background color
  doc.fontSize(14)
     .font('Helvetica-Bold')
     .fillColor('black')
     .text("PARTICIPANT SIGNATURES", 
           50, 
           doc.y, 
           { align: "center", width: doc.page.width - 100 });
           
  doc.fillColor('black')
     .font('Helvetica')
     .moveDown(1);
  
  // Add participant signature instruction
  doc.fontSize(10)
     .font('Helvetica-Oblique')
     .text("By signing below, I confirm my attendance and participation in this training session.", 
            50, doc.y, { width: doc.page.width - 100 });
            
  doc.moveDown(1);
  
  // Add signature lines for all participants
  for (let i = 0; i < trainingSession.enrollments.length; i++) {
    // Format name properly using firstName and lastName
    const enrollment = trainingSession.enrollments[i];
    const fullName = enrollment.firstName && enrollment.lastName 
      ? `${enrollment.firstName} ${enrollment.lastName}`
      : enrollment.firstName || enrollment.lastName || enrollment.username || "";
      
    // Name
    doc.fontSize(10)
       .font('Helvetica')
       .text(`${i+1}. ${fullName}`, 50, doc.y);
    
    // Signature line
    doc.moveTo(200, doc.y - 5)
       .lineTo(400, doc.y - 5)
       .stroke();
    
    // Date line
    doc.moveTo(450, doc.y - 5)
       .lineTo(550, doc.y - 5)
       .stroke();
    
    doc.moveDown(1);
    
    // Add a new page if we're running out of space (roughly 20 lines per page)
    if ((i + 1) % 20 === 0 && i + 1 < trainingSession.enrollments.length) {
      doc.addPage();
      
      // Add header for continuation page
      doc.fontSize(14)
         .font('Helvetica-Bold')
         .fillColor('black')
         .text("PARTICIPANT SIGNATURES (CONTINUED)", 
              50, 50, 
              { align: "center", width: doc.page.width - 100 });
              
      doc.moveDown(1);
    }
  }
 
  // Add 10 blank lines for walk-ins
  for (let i = 0; i < 10; i++) {
    // Blank line for name
    doc.fontSize(10)
       .font('Helvetica')
       .text(`${trainingSession.enrollments.length + i + 1}. `, 50, doc.y);
    
    // Name line
    doc.moveTo(80, doc.y - 5)
       .lineTo(190, doc.y - 5)
       .stroke();
    
    // Signature line
    doc.moveTo(200, doc.y - 5)
       .lineTo(400, doc.y - 5)
       .stroke();
    
    // Date line
    doc.moveTo(450, doc.y - 5)
       .lineTo(550, doc.y - 5)
       .stroke();
    
    doc.moveDown(1);
  }
  
  // Reset to black for text
  doc.fillColor('black');
  
  // Add footer with more details at the absolute bottom of the page
  doc.fontSize(9)
     .text(
       `Generated by Anytime Safety Services | ${new Date().toLocaleDateString()} at ${new Date().toLocaleTimeString()}`,
       50,
       doc.page.height - 65,
       { align: 'center' }
     );
     
  return doc;
}