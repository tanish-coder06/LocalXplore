const multer = require("multer");
const path = require("path");
const fs = require("fs");
const crypto = require("crypto");

// Directory where listing photos will be stored
const uploadDirectory = path.join(__dirname, "../uploads");

// Create uploads directory if it doesn't exist
if (!fs.existsSync(uploadDirectory)) {
    fs.mkdirSync(uploadDirectory, { recursive: true });
}

// Configure how uploaded files are stored
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDirectory);
    },

    filename: (req, file, cb) => {
        // Generate a unique filename to prevent overwriting
        const uniqueName = crypto.randomUUID();

        // Determine extension from the declared MIME type
        const extensions = {
            "image/jpeg": ".jpg",
            "image/png": ".png",
            "image/webp": ".webp"
        };

        const extension = extensions[file.mimetype];

        cb(null, `listing-${uniqueName}${extension || ""}`);
    }
});

// Accept only supported image formats
const fileFilter = (req, file, cb) => {
    const allowedTypes = [
        "image/jpeg",
        "image/png",
        "image/webp"
    ];

    if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
    } else {
        cb(
            new Error(
                "Only JPG, PNG, and WebP images are allowed."
            )
        );
    }
};

// Configure Multer
const upload = multer({
    storage,
    fileFilter,

    limits: {
        fileSize: 5 * 1024 * 1024, // Maximum 5 MB per photo
        files: 5 // Maximum 5 photos
    }
});

module.exports = upload;