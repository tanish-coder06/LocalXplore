import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ImagePlus,
  Star,
  Trash2,
  Loader2,
  ImageOff,
} from "lucide-react";

import Navbar from "../../components/Navbar";
import api from "../../services/api";

const MAX_PHOTOS = 5;
const MAX_FILE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"];

const BACKEND_URL = (
  import.meta.env.VITE_BACKEND_URL || "http://localhost:5000"
).replace(/\/$/, "");

const getImageUrl = (imagePath) => {
  if (!imagePath) return null;

  if (/^https?:\/\//i.test(imagePath)) {
    return imagePath;
  }

  return `${BACKEND_URL}/${imagePath.replace(/^\/+/, "")}`;
};

const categories = [
  "Heritage",
  "Food",
  "Adventure",
  "Culture",
  "Shopping",
  "Nature",
  "Other",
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

function EditExperience() {
  const navigate = useNavigate();
  const { id } = useParams();

  const fileInputRef = useRef(null);
  const photosRef = useRef([]);

  const [formData, setFormData] = useState(initialFormData);

  // Each item:
  // Existing: { key, id, url, type: "existing" }
  // New:      { key, file, preview, type: "new" }
  const [photos, setPhotos] = useState([]);

  const [primaryKey, setPrimaryKey] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);

  const setPhotosSafely = (updater) => {
    setPhotos((previous) => {
      const next =
        typeof updater === "function" ? updater(previous) : updater;

      photosRef.current = next;
      return next;
    });
  };

  // Load listing and its existing photos
  useEffect(() => {
    let cancelled = false;

    const fetchExperience = async () => {
      setLoading(true);
      setError("");
      setLoadFailed(false);

      try {
        const token = localStorage.getItem("token");

        if (!token) {
          throw new Error("Please log in as a guide.");
        }

        const response = await api.get("/experiences/my", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        if (cancelled) return;

        const selectedExperience = (
          response.data.experiences || []
        ).find(
          (experience) => String(experience.id) === String(id)
        );

        if (!selectedExperience) {
          setLoadFailed(true);
          setError("Listing not found or access denied.");
          return;
        }

        setFormData({
          title: selectedExperience.title || "",
          category: selectedExperience.category || "",
          city: selectedExperience.city || "",
          location: selectedExperience.location || "",
          duration_hours:
            selectedExperience.duration_hours ?? "",
          price: selectedExperience.price ?? "",
          description: selectedExperience.description || "",
        });

        const existingPhotos = (
          selectedExperience.photos || []
        ).map((photo) => ({
          key: `existing-${photo.id}`,
          id: photo.id,
          url: photo.image_url,
          type: "existing",
        }));

        // Support older listings that only have an image URL.
        if (
          existingPhotos.length === 0 &&
          selectedExperience.image
        ) {
          existingPhotos.push({
            key: "legacy-image",
            id: null,
            url: selectedExperience.image,
            type: "existing",
          });
        }

        setPhotosSafely(existingPhotos);

        const primary = (
          selectedExperience.photos || []
        ).find((photo) => Number(photo.is_primary) === 1);

        setPrimaryKey(
          primary
            ? `existing-${primary.id}`
            : existingPhotos[0]?.key || null
        );
      } catch (err) {
        if (cancelled) return;

        console.error("Load Listing Error:", err);

        setLoadFailed(true);
        setError(
          err.response?.data?.message ||
            err.message ||
            "Failed to load listing details."
        );
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchExperience();

    return () => {
      cancelled = true;
    };
  }, [id]);

  // Release browser preview URLs on unmount
  useEffect(() => {
    return () => {
      photosRef.current.forEach((photo) => {
        if (photo.type === "new" && photo.preview) {
          URL.revokeObjectURL(photo.preview);
        }
      });
    };
  }, []);

  const handleChange = (event) => {
    const { name, value } = event.target;

    setFormData((previous) => ({
      ...previous,
      [name]: value,
    }));

    setError("");
    setMessage("");
  };

  const handleAddPhotos = (event) => {
    const files = Array.from(event.target.files || []);

    if (!files.length) return;

    const availableSlots = MAX_PHOTOS - photosRef.current.length;

    if (files.length > availableSlots) {
      setError(
        `You can have a maximum of ${MAX_PHOTOS} photos per listing.`
      );
      event.target.value = "";
      return;
    }

    for (const file of files) {
      if (!ALLOWED_TYPES.includes(file.type)) {
        setError("Only JPG, PNG, and WebP photos are allowed.");
        event.target.value = "";
        return;
      }

      if (file.size > MAX_FILE_SIZE) {
        setError("Each photo must be 5 MB or smaller.");
        event.target.value = "";
        return;
      }
    }

    const newPhotos = files.map((file) => ({
      key: `new-${crypto.randomUUID()}`,
      file,
      preview: URL.createObjectURL(file),
      type: "new",
    }));

    setPhotosSafely((previous) => [...previous, ...newPhotos]);

    if (!primaryKey && newPhotos.length) {
      setPrimaryKey(newPhotos[0].key);
    }

    setError("");
    setMessage("");

    event.target.value = "";
  };

  const handleRemovePhoto = (photoKey) => {
    const selected = photosRef.current.find(
      (photo) => photo.key === photoKey
    );

    if (!selected) return;

    const remaining = photosRef.current.filter(
      (photo) => photo.key !== photoKey
    );

    setPhotosSafely(remaining);

    if (selected.type === "new" && selected.preview) {
      URL.revokeObjectURL(selected.preview);
    }

    if (primaryKey === photoKey) {
      setPrimaryKey(remaining[0]?.key || null);
    }

    setError("");
    setMessage("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (saving) return;

    setError("");
    setMessage("");

    const hours = Number(formData.duration_hours);
    const price = Number(formData.price);

    if (
      formData.duration_hours === "" ||
      !Number.isFinite(hours) ||
      hours < 0 ||
      hours > 99.99
    ) {
      setError("Please enter a valid duration in hours.");
      return;
    }

    if (
      formData.price === "" ||
      !Number.isFinite(price) ||
      price < 0 ||
      price > 99999999.99
    ) {
      setError("Please enter a valid price.");
      return;
    }

    const selectedPhotos = photosRef.current;

    if (selectedPhotos.length > MAX_PHOTOS) {
      setError("A listing cannot contain more than 5 photos.");
      return;
    }

    setSaving(true);

    try {
      const token = localStorage.getItem("token");

      if (!token) {
        throw new Error("Please log in as a guide.");
      }

      const data = new FormData();

      data.append("title", formData.title.trim());
      data.append("category", formData.category);
      data.append("city", formData.city.trim());
      data.append("location", formData.location.trim());
      data.append("duration_hours", String(hours));
      data.append("price", String(price));
      data.append("description", formData.description.trim());

      // IDs of existing database photos to retain
      const keepPhotoIds = selectedPhotos
        .filter(
          (photo) =>
            photo.type === "existing" && photo.id !== null
        )
        .map((photo) => photo.id);

      data.append(
        "keepPhotoIds",
        JSON.stringify(keepPhotoIds)
      );

      // New photos to upload
      selectedPhotos
        .filter((photo) => photo.type === "new")
        .forEach((photo) => {
          data.append("photos", photo.file);
        });

      // Identify which photo should become primary
      const primaryPhoto = selectedPhotos.find(
        (photo) => photo.key === primaryKey
      );

      if (primaryPhoto?.type === "existing") {
        if (primaryPhoto.id !== null) {
          data.append(
            "primaryPhotoId",
            String(primaryPhoto.id)
          );
        } else {
          data.append("legacyImage", primaryPhoto.url);
        }
      } else if (primaryPhoto?.type === "new") {
        const newPhotos = selectedPhotos.filter(
          (photo) => photo.type === "new"
        );

        data.append(
          "primaryNewIndex",
          String(
            newPhotos.findIndex(
              (photo) => photo.key === primaryPhoto.key
            )
          )
        );
      }

      // For old listings without rows in experience_images
      const legacyPhoto = selectedPhotos.find(
        (photo) =>
          photo.type === "existing" && photo.id === null
      );

      if (legacyPhoto) {
        data.append("legacyImage", legacyPhoto.url);
      }

      const response = await api.put(
        `/experiences/${id}`,
        data,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      setMessage(
        response.data.message ||
          "Listing updated and submitted for admin approval!"
      );

      // Go back to listings after successful update
      navigate("/guide/my-experiences");
    } catch (err) {
      console.error("Update Listing Error:", err);

      setError(
        err.response?.data?.message ||
          err.message ||
          "Failed to update listing."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <Navbar />

      <div className="min-h-screen bg-gray-50 px-6 py-12">
        <div className="max-w-4xl mx-auto">

          <button
            type="button"
            onClick={() => navigate("/guide/my-experiences")}
            className="flex items-center gap-2 text-green-700 font-medium mb-6 hover:underline"
          >
            <ArrowLeft size={18} />
            Back to My Listings
          </button>

          <h1 className="text-3xl font-bold text-green-800 mb-3">
            Edit Listing
          </h1>

          <p className="text-gray-600 mb-8">
            Update your listing information and photos.
            Changes will be submitted for admin approval.
          </p>

          {loading && (
            <div className="flex items-center gap-3 text-gray-600">
              <Loader2 className="animate-spin" size={20} />
              Loading listing details...
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-lg mb-6"
            >
              {error}
            </div>
          )}

          {message && (
            <div
              role="status"
              className="bg-green-50 border border-green-200 text-green-700 p-4 rounded-lg mb-6"
            >
              {message}
            </div>
          )}

          {!loading && !loadFailed && (
            <form
              onSubmit={handleSubmit}
              className="bg-white rounded-2xl shadow-sm border border-gray-100 p-6 md:p-8 space-y-6"
            >

              {/* Title */}
              <div>
                <label
                  htmlFor="title"
                  className="block font-medium text-gray-700 mb-2"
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
                  className="w-full border rounded-lg px-4 py-3"
                />
              </div>

              {/* Category */}
              <div>
                <label
                  htmlFor="category"
                  className="block font-medium text-gray-700 mb-2"
                >
                  Category *
                </label>

                <select
                  id="category"
                  name="category"
                  value={formData.category}
                  onChange={handleChange}
                  required
                  className="w-full border rounded-lg px-4 py-3"
                >
                  <option value="">Select Category</option>

                  {formData.category &&
                    !categories.includes(formData.category) && (
                      <option value={formData.category}>
                        {formData.category}
                      </option>
                    )}

                  {categories.map((category) => (
                    <option key={category} value={category}>
                      {category}
                    </option>
                  ))}
                </select>
              </div>

              {/* City - before Location */}
              <div>
                <label
                  htmlFor="city"
                  className="block font-medium text-gray-700 mb-2"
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
                  className="w-full border rounded-lg px-4 py-3"
                />
              </div>

              {/* Location */}
              <div>
                <label
                  htmlFor="location"
                  className="block font-medium text-gray-700 mb-2"
                >
                  Location *
                </label>

                <input
                  id="location"
                  type="text"
                  name="location"
                  value={formData.location}
                  onChange={handleChange}
                  required
                  maxLength={200}
                  className="w-full border rounded-lg px-4 py-3"
                />
              </div>

              {/* Single duration input */}
              <div>
                <label
                  htmlFor="duration_hours"
                  className="block font-medium text-gray-700 mb-2"
                >
                  Duration (Hours) *
                </label>

                <input
                  id="duration_hours"
                  type="number"
                  name="duration_hours"
                  value={formData.duration_hours}
                  onChange={handleChange}
                  required
                  min="0"
                  max="99.99"
                  step="0.25"
                  className="w-full border rounded-lg px-4 py-3"
                />
              </div>

              {/* Price */}
              <div>
                <label
                  htmlFor="price"
                  className="block font-medium text-gray-700 mb-2"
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
                  className="w-full border rounded-lg px-4 py-3"
                />
              </div>

              {/* Description */}
              <div>
                <label
                  htmlFor="description"
                  className="block font-medium text-gray-700 mb-2"
                >
                  Description
                </label>

                <textarea
                  id="description"
                  name="description"
                  value={formData.description}
                  onChange={handleChange}
                  rows={5}
                  className="w-full border rounded-lg px-4 py-3"
                />
              </div>

              {/* Photos */}
              <div>
                <div className="flex items-center justify-between gap-3 mb-2">
                  <label className="block font-medium text-gray-700">
                    Listing Photos
                  </label>

                  <span className="text-sm text-gray-500">
                    {photos.length}/{MAX_PHOTOS}
                  </span>
                </div>

                <p className="text-sm text-gray-500 mb-4">
                  Add up to 5 JPG, PNG, or WebP photos.
                  Maximum 5 MB each. Select one as the primary photo.
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">

                  {photos.map((photo) => {
                    const imageUrl =
                      photo.type === "new"
                        ? photo.preview
                        : getImageUrl(photo.url);

                    const isPrimary = primaryKey === photo.key;

                    return (
                      <div
                        key={photo.key}
                        className={`relative rounded-xl border-2 overflow-hidden bg-gray-100 ${
                          isPrimary
                            ? "border-green-700"
                            : "border-gray-200"
                        }`}
                      >
                        <div className="h-36 flex items-center justify-center">
                          {imageUrl ? (
                            <img
                              src={imageUrl}
                              alt="Listing preview"
                              className="w-full h-full object-contain"
                            />
                          ) : (
                            <ImageOff
                              size={32}
                              className="text-gray-400"
                            />
                          )}
                        </div>

                        <div className="p-2 space-y-2 bg-white">
                          <button
                            type="button"
                            onClick={() => setPrimaryKey(photo.key)}
                            disabled={saving}
                            className={`w-full flex items-center justify-center gap-1 rounded-lg px-2 py-2 text-xs font-semibold ${
                              isPrimary
                                ? "bg-green-100 text-green-800"
                                : "bg-gray-100 text-gray-700 hover:bg-green-50"
                            }`}
                          >
                            <Star
                              size={14}
                              className={
                                isPrimary ? "fill-green-700" : ""
                              }
                            />

                            {isPrimary
                              ? "Primary Photo"
                              : "Make Primary"}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleRemovePhoto(photo.key)
                            }
                            disabled={saving}
                            className="w-full flex items-center justify-center gap-1 text-xs text-red-600 hover:bg-red-50 rounded-lg px-2 py-2"
                          >
                            <Trash2 size={14} />
                            Remove
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {photos.length < MAX_PHOTOS && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => fileInputRef.current?.click()}
                      className="min-h-48 border-2 border-dashed border-green-300 rounded-xl flex flex-col items-center justify-center gap-3 text-green-700 hover:bg-green-50 disabled:opacity-50"
                    >
                      <ImagePlus size={32} />
                      <span className="font-semibold">
                        Add Photos
                      </span>
                    </button>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  onChange={handleAddPhotos}
                  className="hidden"
                />
              </div>

              {/* Submit */}
              <button
                type="submit"
                disabled={saving}
                className="w-full bg-green-700 text-white py-3 rounded-lg font-semibold hover:bg-green-800 disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {saving && (
                  <Loader2 size={18} className="animate-spin" />
                )}

                {saving
                  ? "Saving Changes..."
                  : "Save Changes"}
              </button>
            </form>
          )}
        </div>
      </div>
    </>
  );
}

export default EditExperience;