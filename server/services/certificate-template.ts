import PDFDocument from "pdfkit";
import path from "path";
import fs from "fs";

export async function generateCertificateDocument(
  certificate: any,
  companyLogoPath?: string | null,
) {
  // Create PDF document with landscape orientation for a certificate-like appearance
  const doc = new PDFDocument({
    margin: 50,
    size: "letter",
    layout: "landscape",
    bufferPages: true, // Enable buffer pages to allow content rearrangement
  });

  // Set background color
  doc.rect(0, 0, doc.page.width, doc.page.height).fill("#f9f9f9");

  // Add decorative border
  const borderWidth = 5;
  doc.lineWidth(borderWidth);
  doc
    .rect(
      borderWidth / 2,
      borderWidth / 2,
      doc.page.width - borderWidth,
      doc.page.height - borderWidth,
    )
    .stroke("#1e3a8a");

  // Define central content area
  const centerX = doc.page.width / 2;

  // Set starting position
  let currentY = 75; // Start position for title

  // Add certificate title at the top
  doc
    .font("Helvetica-Bold")
    .fontSize(28)
    .fillColor("#1e3a8a")
    .text("CERTIFICATE OF COMPLETION", 0, currentY, {
      width: doc.page.width,
      align: "center",
    });
  currentY += 55;

  // Add organization logo at the top based on issuing organization
  try {
    let logoPath;
    const issuingOrg = certificate.issuingOrganization;

    // Determine logo path based on issuing organization
    if (
      issuingOrg === "C.D. Smith" ||
      issuingOrg === "C.D. Smith Construction"
    ) {
      logoPath = path.join(process.cwd(), "uploads", "cd-smith-logo.png");
    } else if (issuingOrg === "Anytime Safety Services") {
      logoPath = path.join(process.cwd(), "uploads", "anytime-safety-logo.png");
    } else {
      // Default to Anytime Safety Services logo
      logoPath = path.join(process.cwd(), "uploads", "anytime-safety-logo.png");
    }

    // If specific logo doesn't exist, try to find a suitable logo
    if (!fs.existsSync(logoPath)) {
      const uploadDir = path.join(process.cwd(), "uploads");
      if (fs.existsSync(uploadDir)) {
        const files = fs.readdirSync(uploadDir);
        const imageFiles = files.filter(
          (file) =>
            file.endsWith(".png") ||
            file.endsWith(".jpg") ||
            file.endsWith(".jpeg"),
        );

        if (imageFiles.length > 0) {
          logoPath = path.join(uploadDir, imageFiles[0]);
        }
      }
    }

    // If a logo is found, add it centered
    if (fs.existsSync(logoPath)) {
      let logoWidth = 300;
      if (issuingOrg === "Anytime Safety Services") {
        logoWidth = 150;
      }
      doc.image(logoPath, centerX - logoWidth / 2, currentY, {
        width: logoWidth,
      });
      currentY += 150; // Adjust based on logo height
    } else {
      currentY += 30; // If no logo, just add some space
    }
  } catch (error) {
    console.error("Error adding organization logo to certificate:", error);
    currentY += 30; // If error, just add some space
  }

  // Add "This certifies that" text
  doc
    .font("Helvetica")
    .fontSize(16)
    .fillColor("#333")
    .text("This certifies that", 0, currentY, {
      width: doc.page.width,
      align: "center",
    });
  currentY += 25;

  // Add employee name (make it prominent)
  doc
    .font("Helvetica-Bold")
    .fontSize(26)
    .fillColor("#1e3a8a")
    .text(
      `${certificate.firstName || ""} ${certificate.lastName || ""}`,
      0,
      currentY,
      { width: doc.page.width, align: "center" },
    );
  currentY += 35;

  // Add employee number if available
  if (certificate.employeeNumber) {
    doc
      .font("Helvetica")
      .fontSize(14)
      .fillColor("#333")
      .text(`Employee No: ${certificate.employeeNumber}`, 0, currentY, {
        width: doc.page.width,
        align: "center",
      });
    currentY += 20;
  }

  // Add certificate details
  doc
    .font("Helvetica")
    .fontSize(16)
    .fillColor("#333")
    .text("has successfully completed the requirements for", 0, currentY, {
      width: doc.page.width,
      align: "center",
    });
  currentY += 25;

  // Add certification type (make it prominent)
  doc
    .font("Helvetica-Bold")
    .fontSize(24)
    .fillColor("#1e3a8a")
    .text(certificate.offeringName || "Safety Certification", 0, currentY, {
      width: doc.page.width,
      align: "center",
    });
  currentY += 35;

  // Add date information
  const issuedDate = certificate.issuedDate
    ? new Date(certificate.issuedDate).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : "N/A";

  const expiryDate = certificate.expiryDate
    ? new Date(certificate.expiryDate).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : "Does not expire";

  doc.font("Helvetica").fontSize(14).fillColor("#333");

  doc.text(`Issued on: ${issuedDate}`, 0, currentY, {
    width: doc.page.width,
    align: "center",
  });
  currentY += 20;

  if (certificate.expiryDate) {
    doc.text(`Valid until: ${expiryDate}`, 0, currentY, {
      width: doc.page.width,
      align: "center",
    });
    currentY += 20;
  }

  // Add issuing organization if available
  if (certificate.issuingOrganization) {
    doc.text(`Issued by: ${certificate.issuingOrganization}`, 0, currentY, {
      width: doc.page.width,
      align: "center",
    });
    currentY += 20;
  }

  // Add training session information if available - make it much more prominent with highlighting
  if (certificate.trainingSessionId && certificate.trainingSessionName) {
    // Create a box with light blue background for the training session
    doc
      .rect(100, currentY, doc.page.width - 200, 30)
      .fillColor("#e1effe") // Light blue background
      .fill();

    doc
      .font("Helvetica-Bold")
      .fontSize(18)
      .fillColor("#1e3a8a")
      .text(
        `TRAINING SESSION: ${certificate.trainingSessionName}`,
        0,
        currentY + 10,
        {
          width: doc.page.width,
          align: "center",
        },
      );
    currentY += 40; // Add extra space after highlighted box
  }

  // Add signature section - calculate position to ensure it's placed in a good spot
  // Minimum space from content above, but not too far
  const signatureY = Math.min(currentY + 25, doc.page.height - 60);

  // Determine signature and text based on issuing organization
  let signatureName,
    signatureTitle,
    websiteUrl,
    signatureFilename,
    showSignature;

  if (
    certificate.issuingOrganization === "C.D. Smith" ||
    certificate.issuingOrganization === "C.D. Smith Construction"
  ) {
    // For C.D. Smith certificates - no signature section at all
    showSignature = false;
    signatureName = "";
    signatureTitle = "";
    websiteUrl = "";
    signatureFilename = "";
  } else {
    // Default to Anytime Safety Services
    showSignature = true;
    signatureName = "Jim Kinateder, Owner";
    signatureTitle = "";
    websiteUrl = "www.anytimesafetyservices.com";
    signatureFilename = "jim-signature.png";
  }

  // Only show signature section for non-C.D. Smith certificates
  if (showSignature) {
    // Add organization signature
    try {
      let signaturePath = path.join(
        process.cwd(),
        "uploads",
        signatureFilename,
      );
      let hasSignature = fs.existsSync(signaturePath);

      // If the file doesn't exist, look for alternatives
      if (!hasSignature) {
        const uploadDir = path.join(process.cwd(), "uploads");
        if (fs.existsSync(uploadDir)) {
          const files = fs.readdirSync(uploadDir);

          // Look for signature files
          const sigFiles = files.filter(
            (file) =>
              file.toLowerCase().includes("signature") ||
              file.toLowerCase().includes("sig") ||
              file.toLowerCase().includes("kinateder"),
          );

          if (sigFiles.length > 0) {
            signaturePath = path.join(uploadDir, sigFiles[0]);
            hasSignature = fs.existsSync(signaturePath);
          }
        }
      }

      // Add signature if found
      if (hasSignature) {
        const sigWidth = 150;
        doc.image(signaturePath, centerX - sigWidth / 2, signatureY - 30, {
          width: sigWidth,
        });
      }
    } catch (error) {
      console.error("Error adding signature image:", error);
    }

    // Add signature line and text
    const lineWidth = 200;

    doc
      .lineWidth(1)
      .moveTo(centerX - lineWidth / 2, signatureY)
      .lineTo(centerX + lineWidth / 2, signatureY)
      .stroke("#333");

    doc
      .fontSize(10)
      .text(signatureName, centerX - lineWidth / 2, signatureY + 10, {
        width: lineWidth,
        align: "center",
      });

    // Add website URL under the signature
    doc
      .fontSize(10)
      .fillColor("#333")
      .text(websiteUrl, centerX - lineWidth / 2, signatureY + 20, {
        width: lineWidth,
        align: "center",
      });
  }

  // Add logo at bottom left - use Anytime Safety Services logo for C.D. Smith certificates
  try {
    let bottomLeftLogoPath;

    if (
      certificate.issuingOrganization === "C.D. Smith" ||
      certificate.issuingOrganization === "C.D. Smith Construction"
    ) {
      // For C.D. Smith certificates, use Anytime Safety Services logo in bottom left
      bottomLeftLogoPath = path.join(
        process.cwd(),
        "uploads",
        "anytime-safety-logo.png",
      );
    } else if (companyLogoPath && fs.existsSync(companyLogoPath)) {
      // For other certificates, use the original company logo
      bottomLeftLogoPath = companyLogoPath;
    }

    if (bottomLeftLogoPath && fs.existsSync(bottomLeftLogoPath)) {
      try {
        const logoWidth = 150; // Restored to larger size
        const logoX = 40; // Position from left edge
        const logoY = doc.page.height - 40; // Position from bottom with more space

        // Get the actual image to calculate proper scaling
        const image = doc.openImage(bottomLeftLogoPath);
        const aspectRatio = image.width / image.height;
        const logoHeight = logoWidth / aspectRatio;

        // Ensure logo doesn't go off the page
        const maxHeight = 150; // Increased maximum height allowed
        const finalHeight = Math.min(logoHeight, maxHeight);
        const finalWidth = finalHeight * aspectRatio;

        doc.image(bottomLeftLogoPath, logoX, logoY - finalHeight, {
          width: finalWidth,
          height: finalHeight,
        });
      } catch (imageError) {
        console.error("Error sizing logo image:", imageError);
        // Fallback to simple positioning if image sizing fails
        const logoWidth = 150;
        doc.image(bottomLeftLogoPath, 40, doc.page.height - 80, {
          width: logoWidth,
        });
      }
    }
  } catch (error) {
    console.error("Error adding logo to bottom left of certificate:", error);
  }

  // Add certificate ID at bottom right
  doc
    .fontSize(10)
    .fillColor("#666")
    .text(`Certificate ID: ${certificate.id}`, 0, doc.page.height - 65, {
      width: doc.page.width - 60,
      align: "right",
    });

  return doc;
}
