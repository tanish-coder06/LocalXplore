import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  MapPin,
  PlusCircle,
  Upload,
  X,
  ImagePlus,
} from "lucide-react";

import Navbar from "../../components/Navbar";
import api from "../../services/api";

const MAX_PHOTOS = 5;
const MAX_FILE_SIZE = 5 * 1024 * 1024;

const ALLOWED_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const initialFormData = {
  title: "",
  category: "",
  city: "",
  location: "",
  duration_hours: "",
  price: "",
  description: "",
};

function CreateExperience() {
  const navigate = useNavigate();

  // Store listing information
  const [formData, setFormData] = useState(initialFormData);

  // Store selected photos and their preview URLs
  const [photos, setPhotos] = useState([]);

  // Index of the photo selected as the main image
  const [mainPhotoIndex, setMainPhotoIndex] = useState(0);

  // Form submission states
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Existing LocalXplore categories
  const categories = [
    "Heritage",
    "Food",
    "Adventure",
    "Culture",
    "Shopping",
    "Nature",
    "Other",
  ];

  // Release preview URLs when the component unmounts
  useEffect(() => {
    return () => {
      // Preview URLs are also released when photos are removed.
    };
  }, []);

  // Update form values
  const handleChange = (e) => {
    const { name, value } = e.target;

    setFormData((previousData) => ({
      ...previousData,
      [name]: value,
    }));
  };

  // Handle photos selected from the device
  const handlePhotoChange = (e) => {
    const selectedFiles = Array.from(e.target.files || []);

    setError("");
    setMessage("");

    if (selectedFiles.length === 0) {
      return;
    }

    const remainingSlots = MAX_PHOTOS - photos.length;

    if (selectedFiles.length > remainingSlots) {
      setError(
        `You can upload a maximum of ${MAX_PHOTOS} photos. ` +
          `You have ${remainingSlots} slot(s) remaining.`
      );

      e.target.value = "";
      return;
    }

    const validFiles = [];

    for (const file of selectedFiles) {
      // Validate image format
      if (!ALLOWED_TYPES.includes(file.type)) {
        setError(
          "Only JPG, PNG, and WebP images are allowed."
        );

        e.target.value = "";
        return;
      }

      // Validate image size
      if (file.size > MAX_FILE_SIZE) {
        setError(
          `"${file.name}" exceeds the maximum size of 5 MB.`
        );

        e.target.value = "";
        return;
      }

      validFiles.push({
        id: crypto.randomUUID(),
        file,
        preview: URL.createObjectURL(file),
      });
    }

    setPhotos((previousPhotos) => [
      ...previousPhotos,
      ...validFiles,
    ]);

    // Allow selecting the same file again later
    e.target.value = "";
  };

  // Remove a selected photo
  const handleRemovePhoto = (indexToRemove) => {
    const photoToRemove = photos[indexToRemove];

    if (photoToRemove) {
      URL.revokeObjectURL(photoToRemove.preview);
    }

    const updatedPhotos = photos.filter(
      (_, index) => index !== indexToRemove
    );

    setPhotos(updatedPhotos);

    // Update main photo selection
    if (updatedPhotos.length === 0) {
      setMainPhotoIndex(0);
    } else if (indexToRemove === mainPhotoIndex) {
      setMainPhotoIndex(0);
    } else if (indexToRemove < mainPhotoIndex) {
      setMainPhotoIndex(mainPhotoIndex - 1);
    }

    setError("");
  };

  // Select a main listing photo
  const handleSetMainPhoto = (index) => {
    setMainPhotoIndex(index);
  };

  // Submit listing to backend
  const handleSubmit = async (e) => {
    e.preventDefault();

    setMessage("");
    setError("");

    // Validate number of photos
    if (photos.length > MAX_PHOTOS) {
      setError("Maximum 5 photos are allowed.");
      return;
    }

    // Validate duration
    const hours =
      formData.duration_hours === ""
        ? null
        : Number(formData.duration_hours);

    if (
      hours !== null &&
      (!Number.isFinite(hours) || hours < 0 || hours > 99.99)
    ) {
      setError("Please enter a valid duration.");
      return;
    }

    // Validate price
    const price = Number(formData.price);

    if (
      !Number.isFinite(price) ||
      price < 0 ||
      price > 99999999.99
    ) {
      setError("Please enter a valid price.");
      return;
    }

    setLoading(true);

    try {
      const token = localStorage.getItem("token");

      if (!token) {
        setError("Please log in as a guide.");
        return;
      }

      // Create multipart/form-data request
      const data = new FormData();

      data.append("title", formData.title.trim());
      data.append("category", formData.category);
      data.append("city", formData.city.trim());
      data.append("location", formData.location.trim());

      // Send only one duration input
      data.append(
        "duration_hours",
        formData.duration_hours
      );

      data.append("price", String(price));
      data.append(
        "description",
        formData.description.trim()
      );

      // Send main photo first because backend uses
      // the first uploaded image as the primary image
      const orderedPhotos = [
        ...photos.slice(mainPhotoIndex),
        ...photos.slice(0, mainPhotoIndex),
      ];

      // Keep remaining photos in their original relative order
      const mainPhoto = photos[mainPhotoIndex];

      const finalPhotos = [
        mainPhoto,
        ...photos.filter(
          (photo) => photo.id !== mainPhoto.id
        ),
      ];

      finalPhotos.forEach((photo) => {
        data.append("photos", photo.file);
      });

      // Submit listing and photos
      const response = await api.post(
        "/experiences",
        data,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      // Show success message
      setMessage(
        response.data.message ||
          "Listing submitted for admin approval!"
      );

      // Reset form
      setFormData(initialFormData);

      // Release preview URLs
      photos.forEach((photo) => {
        URL.revokeObjectURL(photo.preview);
      });

      setPhotos([]);
      setMainPhotoIndex(0);

      // Return to My Listings after successful submission
      navigate("/guide/my-experiences");
    } catch (err) {
      console.error("Create Listing Error:", err);

      setError(
        err.response?.data?.message ||
          "Failed to create listing. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Navbar />

      <div className="min-h-screen bg-gray-50 px-6 py-12">
        <div className="max-w-3xl mx-auto">

          {/* Back Button */}
          <button
            type="button"
            onClick={() => navigate("/guide/dashboard")}
            className="flex items-center gap-2 text-green-700 font-medium mb-6 hover:text-green-800"
          >
            <ArrowLeft size={20} />
            Back to Dashboard
          </button>

          {/* Page Heading */}
          <div className="mb-8">
            <h1 className="text-3xl md:text-4xl font-bold text-green-800 flex items-center gap-3">
              <PlusCircle size={32} />
              Create Listing
            </h1>

            <p className="text-gray-600 mt-3">
              Create a new tour or activity and submit it
              for admin approval.
            </p>
          </div>

          {/* Form Container */}
          <div className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 md:p-8">

            {/* Success Message */}
            {message && (
              <div className="bg-green-50 border border-green-200 text-green-700 rounded-lg p-4 mb-6">
                {message}
              </div>
            )}

            {/* Error Message */}
            {error && (
              <div className="bg-red-50 border border-red-200 text-red-700 rounded-lg p-4 mb-6">
                {error}
              </div>
            )}

            <form
              onSubmit={handleSubmit}
              className="space-y-6"
            >

              {/* Listing Title */}
              <div>
                <label
                  htmlFor="title"
                  className="block text-gray-700 font-medium mb-2"
                >
                  Listing Title *
                </label>

                <input
                  id="title"
                  type="text"
                  name="title"
                  value={formData.title}
                  onChange={handleChange}
                  required
                  maxLength={200}
                  placeholder="e.g. Chandni Chowk Heritage Walk"
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-green-600"
                />
              </div>

              {/* Category */}
              <div>
                <label
                  htmlFor="category"
                  className="block text-gray-700 font-medium mb-2"
                >
                  Category *
                </label>

                <select
                  id="category"
                  name="category"
                  value={formData.category}
                  onChange={handleChange}
                  required
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-green-600"
                >
                  <option value="">
                    Select a category
                  </option>

                  {categories.map((category) => (
                    <option
                      key={category}
                      value={category}
                    >
                      {category}
                    </option>
                  ))}
                </select>
              </div>

              {/* CITY FIRST */}
              <div>
                <label
                  htmlFor="city"
                  className="block text-gray-700 font-medium mb-2"
                >
                  City *
                </label>

                <input
                  id="city"
                  type="text"
                  name="city"
                  value={formData.city}
                  onChange={handleChange}
                  required
                  maxLength={100}
                  placeholder="e.g. Delhi"
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-green-600"
                />
              </div>

              {/* LOCATION AFTER CITY */}
              <div>
                <label
                  htmlFor="location"
                  className="block text-gray-700 font-medium mb-2"
                >
                  Location *
                </label>

                <div className="relative">
                  <MapPin
                    size={20}
                    className="absolute left-3 top-3.5 text-gray-400"
                  />

                  <input
                    id="location"
                    type="text"
                    name="location"
                    value={formData.location}
                    onChange={handleChange}
                    required
                    maxLength={200}
                    placeholder="e.g. Chandni Chowk"
                    className="w-full border border-gray-300 rounded-lg pl-11 pr-4 py-3 focus:outline-none focus:ring-2 focus:ring-green-600"
                  />
                </div>
              </div>

              {/* SINGLE DURATION FIELD */}
              <div>
                <label
                  htmlFor="duration_hours"
                  className="block text-gray-700 font-medium mb-2"
                >
                  Duration (Hours)
                </label>

                <input
                  id="duration_hours"
                  type="number"
                  name="duration_hours"
                  value={formData.duration_hours}
                  onChange={handleChange}
                  min="0"
                  max="99.99"
                  step="0.25"
                  placeholder="e.g. 2"
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-green-600"
                />

                <p className="text-sm text-gray-500 mt-2">
                  Enter the total duration in hours.
                  Example: 2.5 means 2 hours 30 minutes.
                </p>
              </div>

              {/* Price */}
              <div>
                <label
                  htmlFor="price"
                  className="block text-gray-700 font-medium mb-2"
                >
                  Price (₹) *
                </label>

                <input
                  id="price"
                  type="number"
                  name="price"
                  value={formData.price}
                  onChange={handleChange}
                  required
                  min="0"
                  max="99999999.99"
                  step="0.01"
                  placeholder="e.g. 799"
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-green-600"
                />
              </div>

              {/* Description */}
              <div>
                <label
                  htmlFor="description"
                  className="block text-gray-700 font-medium mb-2"
                >
                  Description
                </label>

                <textarea
                  id="description"
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  rows={5}
                  placeholder="Describe what travelers will experience..."
                  className="w-full border border-gray-300 rounded-lg px-4 py-3 focus:outline-none focus:ring-2 focus:ring-green-600"
                />
              </div>

              {/* PHOTO UPLOAD SECTION */}
              <div>
                <label className="block text-gray-700 font-medium mb-2">
                  Listing Photos
                </label>

                <p className="text-sm text-gray-500 mb-4">
                  Upload up to 5 photos (JPG, PNG, or WebP).
                  Maximum size: 5 MB per photo.
                </p>

                {/* Upload Area */}
                <label
                  htmlFor="photos"
                  className="flex flex-col items-center justify-center w-full min-h-44 border-2 border-dashed border-green-300 rounded-xl bg-green-50 cursor-pointer hover:bg-green-100 transition px-4 py-8"
                >
                  <Upload
                    size={36}
                    className="text-green-700 mb-3"
                  />

                  <span className="text-green-800 font-semibold">
                    Click to Choose Photos
                  </span>

                  <span className="text-sm text-gray-500 mt-2">
                    {photos.length} of {MAX_PHOTOS} photos selected
                  </span>
                </label>

                <input
                  id="photos"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handlePhotoChange}
                  disabled={
                    loading ||
                    photos.length >= MAX_PHOTOS
                  }
                  className="sr-only"
                />

                {/* PHOTO PREVIEWS */}
                {photos.length > 0 && (
                  <div className="mt-6">
                    <h3 className="text-gray-800 font-semibold mb-3 flex items-center gap-2">
                      <ImagePlus size={20} />
                      Selected Photos
                    </h3>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                      {photos.map((photo, index) => (
                        <div
                          key={photo.id}
                          className={`relative rounded-xl overflow-hidden border-2 ${
                            mainPhotoIndex === index
                              ? "border-green-600"
                              : "border-gray-200"
                          }`}
                        >
                          <img
                            src={photo.preview}
                            alt={`Listing preview ${index + 1}`}
                            className="w-full h-36 object-cover"
                          />

                          {/* Remove Photo */}
                          <button
                            type="button"
                            onClick={() =>
                              handleRemovePhoto(index)
                            }
                            disabled={loading}
                            aria-label={`Remove photo ${index + 1}`}
                            className="absolute top-2 right-2 bg-red-600 text-white rounded-full p-1 hover:bg-red-700 disabled:opacity-50"
                          >
                            <X size={16} />
                          </button>

                          {/* Main Photo Label */}
                          {mainPhotoIndex === index ? (
                            <div className="bg-green-700 text-white text-xs text-center py-2 font-medium">
                              Main Photo
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                handleSetMainPhoto(index)
                              }
                              disabled={loading}
                              className="w-full bg-gray-100 text-gray-700 text-xs py-2 hover:bg-green-100 disabled:opacity-50"
                            >
                              Set as Main
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* SUBMIT BUTTON */}
              <button
                type="submit"
                disabled={loading}
                className="w-full bg-green-700 text-white py-3 rounded-lg font-semibold hover:bg-green-800 transition disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loading
                  ? "Submitting Listing..."
                  : "Submit Listing for Approval"}
              </button>

            </form>
          </div>
        </div>
      </div>
    </>
  );
}

export default CreateExperience;