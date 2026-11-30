import { useEffect, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import api from "../services/api";

import {
  MapPin,
  Clock,
  Star,
  Users,
  ArrowLeft,
  CalendarDays,
  CheckCircle,
  CreditCard,
  Heart,
  ImageOff,
} from "lucide-react";

import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import ExperienceReviews from "../components/ExperienceReviews";

// Backend URL for uploaded listing photos
const BACKEND_URL = (
  import.meta.env.VITE_BACKEND_URL ||
  "http://localhost:5000"
).replace(/\/$/, "");

// Convert image paths into accessible URLs
const getImageUrl = (imagePath) => {
  if (!imagePath || typeof imagePath !== "string") {
    return null;
  }

  const image = imagePath.trim();

  // Existing externally hosted images
  if (
    image.startsWith("https://") ||
    image.startsWith("http://")
  ) {
    return image;
  }

  // Uploaded LocalXplore images
  if (image.startsWith("/uploads/")) {
    return `${BACKEND_URL}${image}`;
  }

  if (image.startsWith("uploads/")) {
    return `${BACKEND_URL}/${image}`;
  }

  return null;
};

// Get all listing photos without duplicates
const getListingPhotos = (experience) => {
  const photos = [];

  // Existing main image
  if (experience?.image) {
    photos.push(experience.image);
  }

  // Additional images returned by backend
  if (Array.isArray(experience?.photos)) {
    experience.photos.forEach((photo) => {
      const imagePath =
        typeof photo === "string"
          ? photo
          : photo?.image_url;

      if (imagePath && !photos.includes(imagePath)) {
        photos.push(imagePath);
      }
    });
  }

  return photos;
};

// Display duration consistently
const getDurationText = (experience) => {
  if (experience?.duration) {
    return experience.duration;
  }

  const hours =
    experience?.duration_hours ??
    experience?.durationHours;

  if (
    hours !== null &&
    hours !== undefined &&
    hours !== ""
  ) {
    return `${hours} hours`;
  }

  return "Duration not specified";
};

function ExperienceDetails() {
  const { id } = useParams();
  const navigate = useNavigate();

  // Listing states
  const [experience, setExperience] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Photo gallery states
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState(0);
  const [imageError, setImageError] = useState(false);

  // Favorite states
  const [isFavorite, setIsFavorite] = useState(false);
  const [favoriteLoading, setFavoriteLoading] = useState(false);
  const [favoriteError, setFavoriteError] = useState("");

  // Fetch active listing details
  useEffect(() => {
    let cancelled = false;

    const fetchExperience = async () => {
      setLoading(true);
      setError("");
      setSelectedPhotoIndex(0);
      setImageError(false);

      try {
        const response = await api.get(
          `/experiences/active/${id}`
        );

        if (cancelled) return;

        setExperience(response.data.experience);
      } catch (err) {
        if (cancelled) return;

        console.error(
          "Experience Details Error:",
          err
        );

        setExperience(null);

        setError(
          err.response?.data?.message ||
            "Failed to load tour or activity details."
        );
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    };

    fetchExperience();

    return () => {
      cancelled = true;
    };
  }, [id]);

  // Check whether listing is in tourist favorites
  useEffect(() => {
    let cancelled = false;

    const checkFavorite = async () => {
      const token = localStorage.getItem("token");

      let user = null;

      try {
        user = JSON.parse(
          localStorage.getItem("user") || "null"
        );
      } catch {
        user = null;
      }

      if (!token || user?.role !== "tourist") {
        setIsFavorite(false);
        setFavoriteError("");
        return;
      }

      try {
        const response = await api.get(
          "/favorites/my",
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        if (cancelled) return;

        const savedFavorites =
          response.data.favorites || [];

        const alreadySaved = savedFavorites.some(
          (item) =>
            String(item.id) === String(id)
        );

        setIsFavorite(alreadySaved);
        setFavoriteError("");
      } catch (err) {
        if (cancelled) return;

        console.error(
          "Check Favorite Error:",
          err
        );

        setFavoriteError(
          "Unable to check favorites."
        );
      }
    };

    checkFavorite();

    return () => {
      cancelled = true;
    };
  }, [id]);

  // Add or remove favorite
  const handleFavorite = async () => {
    if (favoriteLoading) return;

    const token = localStorage.getItem("token");

    let user = null;

    try {
      user = JSON.parse(
        localStorage.getItem("user") || "null"
      );
    } catch {
      user = null;
    }

    // Redirect guests to login
    if (!token) {
      alert(
        "Please log in as a tourist to save tours and activities."
      );

      navigate("/login");
      return;
    }

    // Restrict favorites to tourists
    if (user?.role !== "tourist") {
      setFavoriteError(
        "Only tourists can save favorite tours and activities."
      );
      return;
    }

    setFavoriteLoading(true);
    setFavoriteError("");

    try {
      const config = {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      };

      if (isFavorite) {
        await api.delete(
          `/favorites/${id}`,
          config
        );

        setIsFavorite(false);
      } else {
        await api.post(
          `/favorites/${id}`,
          {},
          config
        );

        setIsFavorite(true);
      }
    } catch (err) {
      console.error(
        "Favorite Action Error:",
        err
      );

      setFavoriteError(
        err.response?.data?.message ||
          "Failed to update favorites."
      );
    } finally {
      setFavoriteLoading(false);
    }
  };

  // Select a photo from the gallery
  const handleSelectPhoto = (index) => {
    setSelectedPhotoIndex(index);
    setImageError(false);
  };

  // Loading screen
  if (loading) {
    return (
      <>
        <Navbar />

        <div className="min-h-[60vh] flex items-center justify-center px-6">
          <p className="text-gray-600 text-lg">
            Loading tour & activity details...
          </p>
        </div>

        <Footer />
      </>
    );
  }

  // Listing not found
  if (!experience) {
    return (
      <>
        <Navbar />

        <div className="min-h-[60vh] flex flex-col items-center justify-center px-6 text-center">
          <h2 className="text-3xl font-bold text-gray-800">
            Tour or Activity Not Found
          </h2>

          <p className="text-gray-500 mt-3">
            {error ||
              "Sorry, this tour or activity does not exist."}
          </p>

          <Link
            to="/explore"
            className="mt-6 bg-green-700 text-white px-6 py-3 rounded-full hover:bg-green-800 transition"
          >
            Back to Explore
          </Link>
        </div>

        <Footer />
      </>
    );
  }

  // Photos available for this listing
  const photos = getListingPhotos(experience);

  const selectedPhoto = photos[selectedPhotoIndex];

  const selectedImageUrl = getImageUrl(selectedPhoto);

  const durationText = getDurationText(experience);

  return (
    <>
      <Navbar />

      <div className="bg-gray-50 min-h-screen">

        {/* Back Navigation */}
        <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-16 xl:px-20 pt-8">
          <Link
            to="/explore"
            className="inline-flex items-center gap-2 text-gray-600 hover:text-green-700 transition"
          >
            <ArrowLeft size={18} />
            Back to Explore
          </Link>
        </div>

        {/* Main Content */}
        <div className="max-w-[1440px] mx-auto px-6 sm:px-10 lg:px-16 xl:px-20 py-8">

          {/* PHOTO GALLERY */}
          <div>

            {/* Main Listing Image */}
            <div className="h-[300px] md:h-[480px] rounded-3xl overflow-hidden bg-gray-100 flex items-center justify-center border border-gray-200">

              {selectedImageUrl && !imageError ? (
                <img
                  src={selectedImageUrl}
                  alt={`${experience.title} - Photo ${selectedPhotoIndex + 1}`}
                  className="w-full h-full object-contain"
                  onError={() => {
                    console.error(
                      "Failed to load listing image:",
                      selectedImageUrl
                    );

                    setImageError(true);
                  }}
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center text-gray-500">
                  <ImageOff size={44} />

                  <p className="font-medium mt-3">
                    Photo Not Available
                  </p>
                </div>
              )}

            </div>

            {/* Additional Photo Thumbnails */}
            {photos.length > 1 && (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 mt-4">

                {photos.map((photo, index) => {
                  const thumbnailUrl =
                    getImageUrl(photo);

                  return (
                    <button
                      key={`${photo}-${index}`}
                      type="button"
                      onClick={() =>
                        handleSelectPhoto(index)
                      }
                      aria-label={`View photo ${index + 1}`}
                      aria-pressed={
                        selectedPhotoIndex === index
                      }
                      className={`h-24 rounded-xl overflow-hidden border-2 transition bg-gray-100 ${
                        selectedPhotoIndex === index
                          ? "border-green-700"
                          : "border-gray-200 hover:border-green-300"
                      }`}
                    >
                      {thumbnailUrl ? (
                        <img
                          src={thumbnailUrl}
                          alt={`${experience.title} thumbnail ${index + 1}`}
                          className="w-full h-full object-contain"
                          loading="lazy"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-gray-400">
                          <ImageOff size={24} />
                        </div>
                      )}
                    </button>
                  );
                })}

              </div>
            )}

          </div>

          {/* Details and Booking Section */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 mt-10">

            {/* LEFT SECTION */}
            <div className="lg:col-span-2">

              {/* Category */}
              <span className="inline-block bg-green-100 text-green-800 px-4 py-2 rounded-full text-sm font-semibold">
                {experience.category}
              </span>

              {/* Title */}
              <h1 className="text-3xl md:text-5xl font-bold text-gray-900 mt-5">
                {experience.title}
              </h1>

              {/* Location and Rating */}
              <div className="flex flex-wrap gap-5 mt-5 text-gray-600">

                <div className="flex items-center gap-2">
                  <MapPin
                    size={19}
                    className="text-green-700"
                  />

                  <span>
                    {experience.location}
                    {experience.city
                      ? `, ${experience.city}`
                      : ""}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <Star
                    size={19}
                    className="text-yellow-500 fill-yellow-500"
                  />

                  <span className="font-semibold text-gray-800">
                    {Number(
                      experience.rating || 0
                    ).toFixed(1)}
                  </span>
                </div>

              </div>

              {/* Description */}
              <div className="mt-10">
                <h2 className="text-2xl font-bold text-gray-900">
                  About This Tour & Activity
                </h2>

                <p className="text-gray-600 leading-8 mt-4 whitespace-pre-line">
                  {experience.description ||
                    `Discover ${experience.title} and explore local culture, hidden places, and unique activities with a local host.`}
                </p>
              </div>

              {/* Activity Highlights */}
              <div className="mt-10">

                <h2 className="text-2xl font-bold text-gray-900">
                  Tour & Activity Highlights
                </h2>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 mt-6">

                  {/* Duration */}
                  <div className="bg-white p-5 rounded-2xl border flex items-center gap-4">
                    <Clock
                      className="text-green-700"
                      size={27}
                    />

                    <div>
                      <p className="text-sm text-gray-500">
                        Duration
                      </p>

                      <p className="font-semibold text-gray-800">
                        {durationText}
                      </p>
                    </div>
                  </div>

                  {/* Location */}
                  <div className="bg-white p-5 rounded-2xl border flex items-center gap-4">
                    <MapPin
                      className="text-green-700"
                      size={27}
                    />

                    <div>
                      <p className="text-sm text-gray-500">
                        Location
                      </p>

                      <p className="font-semibold text-gray-800">
                        {experience.location}
                        {experience.city
                          ? `, ${experience.city}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  {/* Activity Type */}
                  <div className="bg-white p-5 rounded-2xl border flex items-center gap-4">
                    <Users
                      className="text-green-700"
                      size={27}
                    />

                    <div>
                      <p className="text-sm text-gray-500">
                        Activity Type
                      </p>

                      <p className="font-semibold text-gray-800">
                        Local Guided Tour or Activity
                      </p>
                    </div>
                  </div>

                  {/* Booking */}
                  <div className="bg-white p-5 rounded-2xl border flex items-center gap-4">
                    <CheckCircle
                      className="text-green-700"
                      size={27}
                    />

                    <div>
                      <p className="text-sm text-gray-500">
                        Booking
                      </p>

                      <p className="font-semibold text-gray-800">
                        Easy Booking
                      </p>
                    </div>
                  </div>

                </div>
              </div>

            </div>

            {/* RIGHT BOOKING CARD */}
            <div>
              <div className="bg-white rounded-3xl shadow-lg border p-7 sticky top-28">

                {/* Price */}
                <p className="text-gray-500">
                  Starting from
                </p>

                <h2 className="text-4xl font-bold text-green-800 mt-2">
                  ₹
                  {Number(
                    experience.price || 0
                  ).toLocaleString("en-IN")}

                  <span className="text-base text-gray-500 font-normal">
                    {" "}/ person
                  </span>
                </h2>

                <hr className="my-6" />

                {/* Booking Information */}
                <div className="space-y-5">

                  <div className="flex items-center gap-3 text-gray-600">
                    <CalendarDays className="text-green-700" />

                    <span>
                      Choose your preferred date
                    </span>
                  </div>

                  <div className="flex items-center gap-3 text-gray-600">
                    <Clock className="text-green-700" />

                    <span>{durationText}</span>
                  </div>

                </div>

                {/* Favorite Button */}
                <button
                  type="button"
                  onClick={handleFavorite}
                  disabled={favoriteLoading}
                  aria-pressed={isFavorite}
                  className={`w-full mt-8 py-4 rounded-xl font-semibold flex items-center justify-center gap-2 border-2 transition disabled:opacity-50 ${
                    isFavorite
                      ? "border-red-500 bg-red-50 text-red-600"
                      : "border-green-700 text-green-700 hover:bg-green-50"
                  }`}
                >
                  <Heart
                    size={20}
                    className={
                      isFavorite
                        ? "fill-red-500"
                        : ""
                    }
                  />

                  {favoriteLoading
                    ? "Updating..."
                    : isFavorite
                    ? "Remove from Favorites"
                    : "Add to Favorites"}
                </button>

                {/* Favorite Error */}
                {favoriteError && (
                  <p
                    className="text-red-600 text-sm mt-3 text-center"
                    role="alert"
                  >
                    {favoriteError}
                  </p>
                )}

                {/* Booking Button */}
                <Link
                  to={`/booking/${experience.id}`}
                  className="w-full mt-4 bg-green-700 hover:bg-green-800 text-white py-4 rounded-xl font-semibold flex items-center justify-center gap-2 transition"
                >
                  <CreditCard size={20} />

                  Book This Tour or Activity
                </Link>

                <p className="text-center text-xs text-gray-400 mt-4">
                  Select your preferred date and participants
                  on the next page.
                </p>

              </div>
            </div>

          </div>

          {/* Reviews & Ratings */}
          <div className="mt-12">
            <ExperienceReviews
              experienceId={experience.id}
            />
          </div>

        </div>
      </div>

      <Footer />
    </>
  );
}

export default ExperienceDetails;