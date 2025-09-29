import PDFDocument from "pdfkit";
import path from "path";
import fs from "fs";

export async function generateEmployeeCertificateReport(employee: any, companyLogoPath?: string | null) {
  // Create PDF document
  const doc = new PDFDocument({ 
    margin: 40,
    size: 'letter'
  });

  // Add more space at the top of the page
  //doc.moveDown(1.5);

  // Add company logo to the top left if available
  try {
    if (companyLogoPath && fs.existsSync(companyLogoPath)) {
      const companyLogoWidth = 120;
      doc.image(companyLogoPath, 50, 50, { width: companyLogoWidth });
    }
  } catch (error) {
    console.error('Error adding company logo to report:', error);
  }

  // Add company logo to top left
  try {
    if (employee.companyLogoUrl) {
      const companyLogoPath = path.join(process.cwd(), employee.companyLogoUrl.replace(/^\//, ''));
      if (fs.existsSync(companyLogoPath)) {
        const companyLogoWidth = 120;
        const logoHeight = 45;

        // Use a fixed aspect ratio for the company logo (2:1 width to height is common for logos)
        const aspectRatio = 2;
        const adjustedHeight = companyLogoWidth / aspectRatio;

        // Calculate vertical offset to center the content within the allocated space
        const verticalOffset = Math.max(0, (logoHeight - adjustedHeight) / 2);

        doc.image(companyLogoPath, 50, 50 + verticalOffset, { 
          width: companyLogoWidth
        });
      }
    }
  } catch (error) {
    console.error('Error adding company logo to report:', error);
  }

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
      const targetHeight = 75; // Target height for visual alignment
      const rightX = doc.page.width - safetyLogoWidth - 50; // 50 is margin

      // Use a fixed aspect ratio for the safety logo (2:1 width to height is common for logos)
      const aspectRatio = 2;
      const adjustedHeight = safetyLogoWidth / aspectRatio;

      // Calculate vertical offset to center the logo vertically
      const verticalOffset = Math.max(0, (targetHeight - adjustedHeight) / 2);

      doc.image(safetyLogoPath, rightX, 30 + verticalOffset, { 
        width: safetyLogoWidth
      });
    }
  } catch (error) {
    console.error('Error adding Anytime Safety logo to report:', error);
  }

  doc.moveDown(5); // Add space after logos for the title

  // Employee Information Section - Left aligned
  doc
    .fontSize(14)
    .text("Employee Information", { align: "left", underline: true })
    .moveDown(0.5);

  const employeeDetails = [
    ["Name:", `${employee.firstName || ""} ${employee.lastName || ""}`],
    ["Employee Number:", employee.employeeNumber || "N/A"],
    ["Job Title:", employee.jobTitle || "N/A"],
    ["Email:", employee.email || "N/A"],
  ];

  employeeDetails.forEach(([label, value]) => {
    doc.text(`${label} ${value}`, { align: "left" });
  });

  doc.moveDown(2);

  // Certificates Section
  doc.fontSize(12).text("Current Certificates", { underline: true }).moveDown();

  // Ensure certificates is an array and not null, then sort alphabetically by certificate type
  const certificates = Array.isArray(employee.certificates)
    ? employee.certificates
        .filter((cert: any) => cert.id !== null)
        .sort((a: any, b: any) => {
          const aName = (a.offeringName || a.description || '').toLowerCase();
          const bName = (b.offeringName || b.description || '').toLowerCase();
          return aName.localeCompare(bName);
        })
    : [];

  if (certificates.length > 0) {
    // Table header with increased column spacing
    const startX = 50;
    let startY = doc.y;
    const rowHeight = 20;
    const columnWidths = [100, 50, 70, 70, 100, 120]; // Adjusted widths for each column
    const pageBottomMargin = 100; // Space to leave at bottom of page for footer

    // Function to draw table headers
    const drawHeaders = () => {
      const headerY = doc.y;
      doc.font("Helvetica-Bold");
      const headers = [
        "Certificate Type",
        "Status",
        "Issued Date",
        "Exp Date",
        "Organization",
        "TRAINING SESSION", // Use all-caps to emphasize
      ];
      headers.forEach((header, i) => {
        let xPos = startX;
        // Calculate x position by adding up previous column widths
        for (let j = 0; j < i; j++) {
          xPos += columnWidths[j];
        }
        doc.text(header, xPos, headerY, { width: columnWidths[i], align: "left" });
      });
      doc.font("Helvetica");
      // Set Y position below headers
      doc.y = headerY + 20;
    };

    // Draw initial headers
    drawHeaders();

    // Table content with dynamic row height and page break logic
    certificates.forEach((cert: any, index: number) => {
      // Calculate required height based on certificate name length
      const certName = cert.offeringName || "N/A";
      const baseRowHeight = 20;
      let requiredHeight = baseRowHeight;
      
      // If certificate name is long, increase row height
      if (certName.length > 15) {
        const estimatedLines = Math.ceil(certName.length / 15);
        requiredHeight = baseRowHeight * estimatedLines;
      }

      // Check if we need to add a new page
      if (doc.y + requiredHeight + 10 > doc.page.height - pageBottomMargin) {
        doc.addPage();
        
        // Add employee info header on new page
        doc.fontSize(14)
           .font("Helvetica-Bold")
           .text(`${employee.firstName || ""} ${employee.lastName || ""} - Certificates (Continued)`, 
                 50, 50, { align: "left" });
        
        // Set position for headers
        doc.y = 80;
        doc.fontSize(12);
        
        // Redraw headers on new page
        drawHeaders();
      }

      const y = doc.y;

      // Certificate Type - allow text wrapping
      doc.text(certName, startX, y, {
        width: columnWidths[0] - 5,
        height: requiredHeight,
        align: "left",
        lineBreak: true
      });

      // Status
      doc.text(cert.status || "N/A", startX + columnWidths[0], y, {
        width: columnWidths[1],
        height: requiredHeight,
        align: "left",
      });

      // Issued Date
      doc.text(
        cert.issuedDate
          ? new Date(cert.issuedDate).toLocaleDateString()
          : "N/A",
        startX + columnWidths[0] + columnWidths[1],
        y,
        { width: columnWidths[2], height: requiredHeight, align: "left" },
      );

      // Expiry Date
      doc.text(
        cert.expiryDate
          ? new Date(cert.expiryDate).toLocaleDateString()
          : "N/A",
        startX + columnWidths[0] + columnWidths[1] + columnWidths[2],
        y,
        { width: columnWidths[3], height: requiredHeight, align: "left" },
      );

      // Organization
      doc.text(
        cert.issuingOrganization || "N/A",
        startX +
          columnWidths[0] +
          columnWidths[1] +
          columnWidths[2] +
          columnWidths[3],
        y,
        { width: columnWidths[4], height: requiredHeight, align: "left" },
      );

      // Training Session - make it more prominent with bold font
      doc.font("Helvetica-Bold")
         .text(
           cert.trainingSessionName || "N/A",
           startX +
             columnWidths[0] +
             columnWidths[1] +
             columnWidths[2] +
             columnWidths[3] +
             columnWidths[4],
           y,
           { width: columnWidths[5], height: requiredHeight, align: "left" },
         )
         .font("Helvetica"); // Return to regular font

      // Move to next row with calculated spacing
      doc.y = y + requiredHeight + 5; // Add 5 pixels padding between rows
    });
  } else {
    doc.text("No certificates found for this employee.").moveDown();
  }

  // Footer - positioned at absolute bottom of current page
  const addFooter = () => {
    doc
    .fontSize(8)
    .text(`Report generated on ${new Date().toLocaleDateString()}`, doc.page.width - 475, doc.page.height - 55, {
      align: "right"
    });
  };

  // Add footer to current page
  addFooter();

  return doc;
}