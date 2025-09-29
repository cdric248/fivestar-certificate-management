import PDFDocument from "pdfkit";
import path from "path";
import fs from "fs";

export async function generateCompanyInfoReport(companies: any[]) {
  // Create PDF in landscape orientation
  const doc = new PDFDocument({ 
    margin: 50,
    layout: 'landscape'
  });

  // Add more space at the top of the page
  doc.moveDown(1.5);
  
  // Add Anytime Safety Services logo to the top right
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
      const safetyLogoWidth = 120;
      const targetHeight = 45; // Target height for visual alignment

      // Get image dimensions to calculate aspect ratio
      const image = doc.openImage(safetyLogoPath);
      const aspectRatio = image.width / image.height;
      const adjustedHeight = safetyLogoWidth / aspectRatio;

      // Calculate vertical offset to center the logo vertically
      const verticalOffset = (targetHeight - adjustedHeight) / 2;

      doc.image(safetyLogoPath, doc.page.width - safetyLogoWidth - 50, 30 + verticalOffset, { 
        width: safetyLogoWidth,
        height: adjustedHeight 
      });
    }
  } catch (error) {
    console.error('Error adding Anytime Safety logo to report:', error);
  }

  doc.moveDown(5); // Add space after logos for the title

  // Add title in center
  doc.fontSize(14)
    .text('Company Information Report', { align: 'center' })
    .moveDown(2);

  // Title with smaller font
  doc.fontSize(14)
    .text('Company Information Report', { align: 'center' })
    .moveDown(2);

  if (companies.length > 0) {
    // Table header with increased column spacing
    const startX = 50;
    let startY = doc.y;
    const rowHeight = 25;
    const columnWidths = [200, 150, 100, 100, 100]; // Adjusted widths for better fit
    const pageWidth = doc.page.width - 100;

    // Draw headers with smaller font
    doc.font('Helvetica-Bold').fontSize(10);
    const headers = [
      'Company Name',
      'Address',
      'Phone',
      'Employees',
      'Certificates'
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

    // Switch to regular font for content
    doc.font('Helvetica').fontSize(9); // Reduced font size for content
    startY += rowHeight;

    // Table content with proper spacing
    companies.forEach((company, index) => {
      // Check if adding this row and footer would exceed page height
      const contentHeight = rowHeight * 1.2; // Height of one row
      const footerHeight = 30; // Reserved space for footer
      const remainingSpace = doc.page.height - doc.y;
      const needsNewPage = remainingSpace < (contentHeight + footerHeight);

      if (needsNewPage) {
        doc.addPage({ layout: 'landscape' });
        doc.y = 50;
        doc.fontSize(9);
      }

      const y = doc.y;

      // Company Name
      doc.text(company.name || 'N/A', startX, y, {
        width: columnWidths[0],
        align: 'left',
        ellipsis: true
      });

      // Address
      doc.text(company.address || 'N/A', startX + columnWidths[0], y, {
        width: columnWidths[1],
        align: 'left',
        ellipsis: true
      });

      // Phone
      doc.text(company.phone || 'N/A', startX + columnWidths[0] + columnWidths[1], y, {
        width: columnWidths[2],
        align: 'left',
        ellipsis: true
      });

      // Employee Count
      doc.text(
        company.employeeCount?.toString() || '0',
        startX + columnWidths[0] + columnWidths[1] + columnWidths[2],
        y,
        { width: columnWidths[3], align: 'left', ellipsis: true }
      );

      // Certificate Count
      doc.text(
        company.certificateCount?.toString() || '0',
        startX + columnWidths[0] + columnWidths[1] + columnWidths[2] + columnWidths[3],
        y,
        { width: columnWidths[4], align: 'left', ellipsis: true }
      );

      doc.moveDown(0.8); // Reduced line spacing
    });

    // Add footer at the absolute bottom of the page
    doc.fontSize(9)
      .text(
        `Report generated on ${new Date().toLocaleDateString()}`,
        50,
        doc.page.height - 50,
        { align: 'right' }
      );
  } else {
    doc.text('No companies found.')
      .moveDown()
      .fontSize(9)
      .text(
        `Report generated on ${new Date().toLocaleDateString()}`,
        50,
        doc.page.height - 50,
        { align: 'right' }
      );
  }

  return doc;
}