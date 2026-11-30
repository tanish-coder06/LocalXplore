const fs = require("fs/promises");
const path = require("path");
const sharp = require("sharp");
// Import the existing MySQL database connection
const db = require("../config/db");

// Controller for creating a new experience
// Create a new listing with optional uploaded photos
exports.createExperience = async (req, res) => {
    const uploadedFiles = req.files || [];
    const createdImagePaths = [];
    let connection;
    let transactionStarted = false;

    // Remove temporary and processed files if creation fails
    const cleanupFiles = async () => {
        const paths = [
            ...uploadedFiles.map((file) => file.path),
            ...createdImagePaths
        ];

        await Promise.allSettled(
            paths.map((filePath) => fs.unlink(filePath))
        );
    };

    try {
        const {
            title,
            category,
            city,
            location,
            duration_hours,
            price,
            description,
            image
        } = req.body;

        const guideId = req.user.id;

        // Validate required fields
        if (
            typeof title !== "string" || !title.trim() ||
            typeof category !== "string" || !category.trim() ||
            typeof city !== "string" || !city.trim() ||
            typeof location !== "string" || !location.trim() ||
            price === undefined || price === null || price === ""
        ) {
            await cleanupFiles();

            return res.status(400).json({
                success: false,
                message: "Please fill all required listing fields."
            });
        }

        // Validate price
        const numericPrice = Number(price);

        if (
            !Number.isFinite(numericPrice) ||
            numericPrice < 0 ||
            numericPrice > 99999999.99
        ) {
            await cleanupFiles();

            return res.status(400).json({
                success: false,
                message: "Please enter a valid price."
            });
        }

        // Validate duration
        const hours =
            duration_hours === "" ||
            duration_hours === undefined ||
            duration_hours === null
                ? null
                : Number(duration_hours);

        if (
            hours !== null &&
            (
                !Number.isFinite(hours) ||
                hours < 0 ||
                hours > 99.99
            )
        ) {
            await cleanupFiles();

            return res.status(400).json({
                success: false,
                message: "Please enter a valid duration."
            });
        }

        // Validate field lengths
        if (
            title.trim().length > 200 ||
            category.trim().length > 100 ||
            city.trim().length > 100 ||
            location.trim().length > 200 ||
            (
                description != null &&
                typeof description !== "string"
            ) ||
            (
                image != null &&
                (
                    typeof image !== "string" ||
                    image.length > 500
                )
            )
        ) {
            await cleanupFiles();

            return res.status(400).json({
                success: false,
                message: "One or more fields contain invalid data."
            });
        }

        // Generate duration text automatically
        const durationText =
            hours !== null ? `${hours} hours` : null;

        // Prepare image URLs
        const imageUrls = [];

        // Process each uploaded image
        for (const file of uploadedFiles) {
            // Read and validate actual image contents
            const metadata = await sharp(file.path).metadata();

            if (
                !["jpeg", "png", "webp"].includes(metadata.format) ||
                !metadata.width ||
                !metadata.height ||
                metadata.width > 8000 ||
                metadata.height > 8000
            ) {
                await cleanupFiles();

                return res.status(400).json({
                    success: false,
                    message: "Invalid image. Use JPG, PNG, or WebP."
                });
            }

            // Convert image to WebP
            const newFilename =
                `${path.parse(file.filename).name}.webp`;

            const newPath = path.join(
                path.dirname(file.path),
                newFilename
            );

            // Avoid writing to the same path for existing WebP files
            const outputPath =
                newPath === file.path
                    ? path.join(
                        path.dirname(file.path),
                        `processed-${file.filename}`
                    )
                    : newPath;

            await sharp(file.path)
                .rotate()
                .resize(1600, 1600, {
                    fit: "inside",
                    withoutEnlargement: true
                })
                .webp({ quality: 80 })
                .toFile(outputPath);

            createdImagePaths.push(outputPath);

            // Delete original uploaded file
            await fs.unlink(file.path);

            // Store relative URL
            imageUrls.push(
                `/uploads/${path.basename(outputPath)}`
            );
        }

        // Uploaded first photo becomes main image
        // Existing image URLs remain supported
        const mainImage =
            imageUrls.length > 0
                ? imageUrls[0]
                : image?.trim() || null;

        // Start database transaction
        connection = await db.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;

        // Insert listing
        const [result] = await connection.query(
            `INSERT INTO experiences
             (
                guide_id,
                title,
                category,
                location,
                city,
                duration,
                duration_hours,
                price,
                description,
                image,
                status
             )
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                guideId,
                title.trim(),
                category.trim(),
                location.trim(),
                city.trim(),
                durationText,
                hours,
                numericPrice,
                description?.trim() || null,
                mainImage,
                "pending"
            ]
        );

        const experienceId = result.insertId;

        // Save each uploaded photo in experience_images
        for (let index = 0; index < imageUrls.length; index++) {
            await connection.query(
                `INSERT INTO experience_images
                 (experience_id, image_url, is_primary)
                 VALUES (?, ?, ?)`,
                [
                    experienceId,
                    imageUrls[index],
                    index === 0
                ]
            );
        }

        await connection.commit();
        transactionStarted = false;

        return res.status(201).json({
            success: true,
            message: "Listing submitted for admin approval!",
            experienceId,
            status: "pending",
            image: mainImage,
            photos: imageUrls
        });

    } catch (error) {
        console.error("Create Listing Error:", error);

        if (connection && transactionStarted) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error(
                    "Transaction Rollback Error:",
                    rollbackError
                );
            }
        }

        await cleanupFiles();

        return res.status(500).json({
            success: false,
            message: "Failed to create listing."
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
};
// Controller to retrieve experiences created by the logged-in guide
// Retrieve all listings belonging to the logged-in guide
exports.getMyExperiences = async (req, res) => {
    try {
        const guideId = req.user.id;

        const [experiences] = await db.query(
            `SELECT
                id,
                title,
                category,
                location,
                city,
                duration,
                duration_hours,
                price,
                rating,
                description,
                image,
                status,
                created_at
             FROM experiences
             WHERE guide_id = ?
             ORDER BY created_at DESC, id DESC`,
            [guideId]
        );

        if (experiences.length > 0) {
            const ids = experiences.map((item) => item.id);

            const placeholders = ids.map(() => "?").join(",");

            const [images] = await db.query(
                `SELECT
                    id,
                    experience_id,
                    image_url,
                    is_primary
                 FROM experience_images
                 WHERE experience_id IN (${placeholders})
                 ORDER BY is_primary DESC, id ASC`,
                ids
            );

            const imagesByExperience = new Map();

            for (const image of images) {
                const listingId = Number(image.experience_id);

                if (!imagesByExperience.has(listingId)) {
                    imagesByExperience.set(listingId, []);
                }

                imagesByExperience.get(listingId).push(image);
            }

            for (const experience of experiences) {
                experience.photos =
                    imagesByExperience.get(Number(experience.id)) || [];
            }
        }

        return res.status(200).json({
            success: true,
            count: experiences.length,
            experiences
        });

    } catch (error) {
        console.error("Get My Listings Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve listings."
        });
    }
};
// Update an experience belonging to the logged-in guide
// Update a listing and manage its uploaded photos
exports.updateExperience = async (req, res) => {
    const uploadedFiles = req.files || [];
    const createdImagePaths = [];

    let connection;
    let transactionStarted = false;
    let committed = false;

    const cleanupNewFiles = async () => {
        const files = [
            ...uploadedFiles.map((file) => file.path),
            ...createdImagePaths
        ];

        await Promise.allSettled(
            files.map((filePath) => fs.unlink(filePath))
        );
    };

    // Only delete files created inside our uploads directory.
    const deleteLocalPhoto = async (imageUrl) => {
        if (
            typeof imageUrl !== "string" ||
            !/^\/uploads\/[a-zA-Z0-9._-]+$/.test(imageUrl)
        ) {
            return;
        }

        const uploadsDirectory = path.resolve(
            __dirname,
            "../uploads"
        );

        const filePath = path.resolve(
            uploadsDirectory,
            path.basename(imageUrl)
        );

        if (path.dirname(filePath) !== uploadsDirectory) {
            return;
        }

        try {
            await fs.unlink(filePath);
        } catch (error) {
            if (error.code !== "ENOENT") {
                console.error("Photo Cleanup Error:", error);
            }
        }
    };

    try {
        const experienceId = Number(req.params.id);
        const guideId = req.user.id;

        if (
            !Number.isSafeInteger(experienceId) ||
            experienceId <= 0
        ) {
            await cleanupNewFiles();

            return res.status(400).json({
                success: false,
                message: "Invalid listing ID."
            });
        }

        const {
            title,
            category,
            city,
            location,
            duration_hours,
            price,
            description,
            keepPhotoIds,
            primaryPhotoId,
            primaryNewIndex,
            legacyImage
        } = req.body;

        // Validate required fields
        if (
            typeof title !== "string" || !title.trim() ||
            typeof category !== "string" || !category.trim() ||
            typeof city !== "string" || !city.trim() ||
            typeof location !== "string" || !location.trim() ||
            price === undefined ||
            price === null ||
            price === ""
        ) {
            await cleanupNewFiles();

            return res.status(400).json({
                success: false,
                message: "Please fill all required listing fields."
            });
        }

        const numericPrice = Number(price);

        if (
            !Number.isFinite(numericPrice) ||
            numericPrice < 0 ||
            numericPrice > 99999999.99
        ) {
            await cleanupNewFiles();

            return res.status(400).json({
                success: false,
                message: "Please enter a valid price."
            });
        }

        const hours =
            duration_hours === "" ||
            duration_hours === null ||
            duration_hours === undefined
                ? null
                : Number(duration_hours);

        if (
            hours !== null &&
            (
                !Number.isFinite(hours) ||
                hours < 0 ||
                hours > 99.99
            )
        ) {
            await cleanupNewFiles();

            return res.status(400).json({
                success: false,
                message: "Please enter a valid duration."
            });
        }

        if (
            title.trim().length > 200 ||
            category.trim().length > 100 ||
            city.trim().length > 100 ||
            location.trim().length > 200 ||
            (
                description != null &&
                typeof description !== "string"
            )
        ) {
            await cleanupNewFiles();

            return res.status(400).json({
                success: false,
                message: "One or more fields contain invalid data."
            });
        }

        let retainedIds;

        try {
            retainedIds = JSON.parse(keepPhotoIds || "[]");
        } catch {
            await cleanupNewFiles();

            return res.status(400).json({
                success: false,
                message: "Invalid photo selection."
            });
        }

        if (
            !Array.isArray(retainedIds) ||
            retainedIds.some(
                (value) =>
                    !Number.isSafeInteger(value) ||
                    value <= 0
            ) ||
            new Set(retainedIds).size !== retainedIds.length
        ) {
            await cleanupNewFiles();

            return res.status(400).json({
                success: false,
                message: "Invalid existing photo IDs."
            });
        }

        // Begin transaction before checking ownership/photos.
        connection = await db.getConnection();

        await connection.beginTransaction();
        transactionStarted = true;

        const [listings] = await connection.query(
            `SELECT id, image
             FROM experiences
             WHERE id = ? AND guide_id = ?
             FOR UPDATE`,
            [experienceId, guideId]
        );

        if (!listings.length) {
            await connection.rollback();
            transactionStarted = false;
            await cleanupNewFiles();

            return res.status(404).json({
                success: false,
                message: "Listing not found or access denied."
            });
        }

        const existingMainImage = listings[0].image;

        const [existingPhotos] = await connection.query(
            `SELECT id, image_url, is_primary
             FROM experience_images
             WHERE experience_id = ?
             ORDER BY is_primary DESC, id ASC
             FOR UPDATE`,
            [experienceId]
        );

        const existingIds = new Set(
            existingPhotos.map((photo) => Number(photo.id))
        );

        if (
            retainedIds.some(
                (photoId) => !existingIds.has(photoId)
            )
        ) {
            await connection.rollback();
            transactionStarted = false;
            await cleanupNewFiles();

            return res.status(400).json({
                success: false,
                message: "One or more selected photos are invalid."
            });
        }

        // Preserve an older image URL only if it matches the
        // listing's current main image and no gallery row exists.
        const useLegacyImage =
            existingPhotos.length === 0 &&
            typeof legacyImage === "string" &&
            legacyImage.length <= 500 &&
            legacyImage === existingMainImage;

        const totalPhotos =
            retainedIds.length +
            uploadedFiles.length +
            (useLegacyImage ? 1 : 0);

        if (totalPhotos > 5) {
            await connection.rollback();
            transactionStarted = false;
            await cleanupNewFiles();

            return res.status(400).json({
                success: false,
                message: "A listing can contain a maximum of 5 photos."
            });
        }

        // Validate the requested primary photo.
        const selectedExistingPrimary =
            primaryPhotoId === undefined ||
            primaryPhotoId === ""
                ? null
                : Number(primaryPhotoId);

        const selectedNewPrimary =
            primaryNewIndex === undefined ||
            primaryNewIndex === ""
                ? null
                : Number(primaryNewIndex);

        if (
            selectedExistingPrimary !== null &&
            (
                !Number.isSafeInteger(selectedExistingPrimary) ||
                !retainedIds.includes(selectedExistingPrimary)
            )
        ) {
            await connection.rollback();
            transactionStarted = false;
            await cleanupNewFiles();

            return res.status(400).json({
                success: false,
                message: "Invalid primary photo."
            });
        }

        if (
            selectedNewPrimary !== null &&
            (
                !Number.isSafeInteger(selectedNewPrimary) ||
                selectedNewPrimary < 0 ||
                selectedNewPrimary >= uploadedFiles.length
            )
        ) {
            await connection.rollback();
            transactionStarted = false;
            await cleanupNewFiles();

            return res.status(400).json({
                success: false,
                message: "Invalid new primary photo."
            });
        }

        // Process newly uploaded photos.
        const newImageUrls = [];

        for (const file of uploadedFiles) {
            const metadata = await sharp(file.path).metadata();

            if (
                !["jpeg", "png", "webp"].includes(metadata.format) ||
                !metadata.width ||
                !metadata.height ||
                metadata.width > 8000 ||
                metadata.height > 8000
            ) {
                const error = new Error(
                    "Invalid image. Use JPG, PNG, or WebP."
                );

                error.statusCode = 400;
                throw error;
            }

            const filename =
                `edited-${path.parse(file.filename).name}.webp`;

            const outputPath = path.join(
                path.dirname(file.path),
                filename
            );

            // Track the output before processing, so even a
            // partially written file can be cleaned up.
            createdImagePaths.push(outputPath);

            await sharp(file.path)
                .rotate()
                .resize(1600, 1600, {
                    fit: "inside",
                    withoutEnlargement: true
                })
                .webp({ quality: 80 })
                .toFile(outputPath);

            await fs.unlink(file.path);

            newImageUrls.push(
                `/uploads/${path.basename(outputPath)}`
            );
        }

        const retainedPhotos = existingPhotos.filter(
            (photo) => retainedIds.includes(Number(photo.id))
        );

        const removedPhotos = existingPhotos.filter(
            (photo) => !retainedIds.includes(Number(photo.id))
        );

        // Determine primary image URL.
        let mainImage = null;

        if (selectedExistingPrimary !== null) {
            const selected = retainedPhotos.find(
                (photo) =>
                    Number(photo.id) === selectedExistingPrimary
            );

            mainImage = selected.image_url;
        } else if (selectedNewPrimary !== null) {
            mainImage = newImageUrls[selectedNewPrimary];
        } else if (useLegacyImage) {
            mainImage = existingMainImage;
        } else if (retainedPhotos.length) {
            mainImage = retainedPhotos[0].image_url;
        } else if (newImageUrls.length) {
            mainImage = newImageUrls[0];
        }

        // Remove gallery records that the guide deleted.
        if (removedPhotos.length) {
            const removedIds = removedPhotos.map(
                (photo) => photo.id
            );

            const placeholders = removedIds
                .map(() => "?")
                .join(",");

            await connection.query(
                `DELETE FROM experience_images
                 WHERE experience_id = ?
                   AND id IN (${placeholders})`,
                [experienceId, ...removedIds]
            );
        }

        // Ensure the existing primary flags are reset.
        await connection.query(
            `UPDATE experience_images
             SET is_primary = FALSE
             WHERE experience_id = ?`,
            [experienceId]
        );

        // Store new photo records.
        for (const imageUrl of newImageUrls) {
            await connection.query(
                `INSERT INTO experience_images
                 (experience_id, image_url, is_primary)
                 VALUES (?, ?, ?)`,
                [
                    experienceId,
                    imageUrl,
                    imageUrl === mainImage
                ]
            );
        }

        // Update the primary flag on retained photos.
        if (selectedExistingPrimary !== null) {
            await connection.query(
                `UPDATE experience_images
                 SET is_primary = TRUE
                 WHERE experience_id = ?
                   AND id = ?`,
                [experienceId, selectedExistingPrimary]
            );
        } else if (
            selectedNewPrimary === null &&
            retainedPhotos.length &&
            mainImage === retainedPhotos[0].image_url
        ) {
            await connection.query(
                `UPDATE experience_images
                 SET is_primary = TRUE
                 WHERE experience_id = ?
                   AND id = ?`,
                [experienceId, retainedPhotos[0].id]
            );
        }

        // If this is a legacy listing, create a gallery record.
        if (useLegacyImage) {
            await connection.query(
                `INSERT INTO experience_images
                 (experience_id, image_url, is_primary)
                 VALUES (?, ?, ?)`,
                [
                    experienceId,
                    existingMainImage,
                    existingMainImage === mainImage
                ]
            );
        }

        // Generate duration text automatically.
        const durationText =
            hours !== null ? `${hours} hours` : null;

        // Update listing and send it for admin approval.
        await connection.query(
            `UPDATE experiences
             SET title = ?,
                 category = ?,
                 city = ?,
                 location = ?,
                 duration = ?,
                 duration_hours = ?,
                 price = ?,
                 description = ?,
                 image = ?,
                 status = 'pending'
             WHERE id = ? AND guide_id = ?`,
            [
                title.trim(),
                category.trim(),
                city.trim(),
                location.trim(),
                durationText,
                hours,
                numericPrice,
                description?.trim() || null,
                mainImage,
                experienceId,
                guideId
            ]
        );

        await connection.commit();
        transactionStarted = false;
        committed = true;

        // Delete removed physical files only after commit.
        // Never delete externally hosted image URLs.
        const removedUrls = removedPhotos.map(
            (photo) => photo.image_url
        );

        if (
            existingMainImage &&
            existingMainImage !== mainImage &&
            !retainedPhotos.some(
                (photo) =>
                    photo.image_url === existingMainImage
            ) &&
            !useLegacyImage
        ) {
            removedUrls.push(existingMainImage);
        }

        const retainedUrls = new Set([
            ...retainedPhotos.map((photo) => photo.image_url),
            ...newImageUrls,
            ...(useLegacyImage ? [existingMainImage] : []),
        ]);

        await Promise.all(
            [...new Set(removedUrls)]
                .filter((url) => !retainedUrls.has(url))
                .map(deleteLocalPhoto)
        );

        return res.status(200).json({
            success: true,
            message:
                "Listing updated and submitted for admin approval!",
            status: "pending",
            image: mainImage
        });

    } catch (error) {
        console.error("Update Listing Error:", error);

        if (connection && transactionStarted) {
            try {
                await connection.rollback();
            } catch (rollbackError) {
                console.error(
                    "Update Rollback Error:",
                    rollbackError
                );
            }
        }

        if (!committed) {
            await cleanupNewFiles();
        }

        return res.status(error.statusCode || 500).json({
            success: false,
            message:
                error.statusCode === 400
                    ? error.message
                    : "Failed to update listing."
        });

    } finally {
        if (connection) {
            connection.release();
        }
    }
};
// Deactivate an experience belonging to the logged-in guide
exports.deactivateExperience = async (req, res) => {
    try {
        // Get experience ID from the URL
        const experienceId = Number(req.params.id);

        // Get guide ID from the verified JWT
        const guideId = req.user.id;

        // Validate experience ID
        if (
            !Number.isSafeInteger(experienceId) ||
            experienceId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid experience ID."
            });
        }

        // Deactivate only an experience owned by this guide
        const [result] = await db.query(
            `UPDATE experiences
             SET status = 'inactive'
             WHERE id = ?
               AND guide_id = ?
               AND status IN ('pending', 'active')`,
            [experienceId, guideId]
        );

        // Check whether an experience was updated
        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message:
                    "Experience not found, access denied, or cannot be deactivated from its current status."
            });
        }

        // Return success response
        return res.status(200).json({
            success: true,
            message: "Experience deactivated successfully!",
            status: "inactive"
        });

    } catch (error) {
        console.error("Deactivate Experience Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to deactivate experience."
        });
    }
};
// Get all active experiences for tourists
exports.getActiveExperiences = async (req, res) => {
    try {
        const [experiences] = await db.query(
            `SELECT
                e.id,
                e.title,
                e.category,
                e.location,
                e.city,
                e.duration,
                e.duration_hours AS durationHours,
                e.price,
                e.rating,
                e.description,
                e.image,
                e.status,
                e.created_at,
                u.full_name AS guide_name
             FROM experiences e
             LEFT JOIN users u ON e.guide_id = u.id
             WHERE e.status = 'active'
             AND u.status = 'active'
             ORDER BY e.created_at DESC, e.id DESC`
        );

        return res.status(200).json({
            success: true,
            count: experiences.length,
            experiences
        });

    } catch (error) {
        console.error("Get Active Experiences Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve experiences."
        });
    }
};
// Get one active experience by ID
// Get active listing details with all uploaded photos
exports.getActiveExperienceById = async (req, res) => {
    try {
        // Get listing ID from URL
        const experienceId = Number(req.params.id);

        // Validate listing ID
        if (
            !Number.isSafeInteger(experienceId) ||
            experienceId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid listing ID."
            });
        }

        // Fetch active listing details
        const [experiences] = await db.query(
            `SELECT
                e.id,
                e.title,
                e.category,
                e.location,
                e.city,
                e.duration,
                e.duration_hours AS durationHours,
                e.price,
                e.rating,
                e.description,
                e.image,
                e.status,
                u.full_name AS guide_name
             FROM experiences e
             JOIN users u
                ON e.guide_id = u.id
             WHERE e.id = ?
               AND e.status = 'active'
               AND u.status = 'active'`,
            [experienceId]
        );

        // Listing not found or unavailable
        if (experiences.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Tour or activity not found or unavailable."
            });
        }

        // Get listing details
        const experience = experiences[0];

        // Fetch all uploaded photos for this listing
        const [images] = await db.query(
            `SELECT
                id,
                image_url,
                is_primary
             FROM experience_images
             WHERE experience_id = ?
             ORDER BY is_primary DESC, id ASC`,
            [experienceId]
        );

        // Attach photos to listing response
        experience.photos = images;

        // Return listing details with photos
        return res.status(200).json({
            success: true,
            experience
        });

    } catch (error) {
        console.error(
            "Get Listing Details Error:",
            error
        );

        return res.status(500).json({
            success: false,
            message: "Failed to retrieve tour or activity details."
        });
    }
};
// Delete a listing belonging to the logged-in guide
exports.deleteExperience = async (req, res) => {
    try {
        // Get listing ID from URL
        const experienceId = Number(req.params.id);

        // Get guide ID from verified JWT
        const guideId = req.user.id;

        // Validate listing ID
        if (
            !Number.isSafeInteger(experienceId) ||
            experienceId <= 0
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid listing ID."
            });
        }

        // Verify that the listing belongs to the logged-in guide
        const [listings] = await db.query(
            `SELECT id
             FROM experiences
             WHERE id = ? AND guide_id = ?`,
            [experienceId, guideId]
        );

        if (listings.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Listing not found or access denied."
            });
        }

        // Check for existing bookings
        const [bookings] = await db.query(
            `SELECT id
             FROM bookings
             WHERE experience_id = ?
             LIMIT 1`,
            [experienceId]
        );

        // Check for existing reviews
        const [reviews] = await db.query(
            `SELECT id
             FROM reviews
             WHERE experience_id = ?
             LIMIT 1`,
            [experienceId]
        );

        // Prevent deletion if booking or review history exists
        if (bookings.length > 0 || reviews.length > 0) {
            return res.status(409).json({
                success: false,
                message:
                    "This listing has associated bookings or reviews. Deactivate it instead."
            });
        }

        // Delete only a listing owned by the authenticated guide
        const [result] = await db.query(
            `DELETE FROM experiences
             WHERE id = ? AND guide_id = ?`,
            [experienceId, guideId]
        );

        if (result.affectedRows === 0) {
            return res.status(404).json({
                success: false,
                message: "Listing not found or access denied."
            });
        }

        return res.status(200).json({
            success: true,
            message: "Listing deleted successfully!"
        });

    } catch (error) {
        console.error("Delete Listing Error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to delete listing."
        });
    }
};