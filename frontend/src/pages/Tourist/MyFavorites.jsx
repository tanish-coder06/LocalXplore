import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Heart,
  MapPin,
  ArrowLeft,
  Trash2,
  ImageOff,
} from "lucide-react";

import Navbar from "../../components/Navbar";
import Footer from "../../components/Footer";
import api from "../../services/api";

// Backend URL for uploaded images
const BACKEND_URL = (
  import.meta.env.VITE_BACKEND_URL || "http://localhost:5000"
).replace(/\/$/, "");

// Convert image paths into complete URLs
const getImageUrl = (imagePath) => {
  if (!imagePath) return "";

  // Already a complete URL
  if (/^https?:\/\//i.test(imagePath)) {
    return imagePath;
  }

  // Handle backend uploads
  return `${BACKEND_URL}/${imagePath.replace(/^\/+/, "")}`;
};

function MyFavorites() {
  const [favorites, setFavorites] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [removingId, setRemovingId] = useState(null);

  // Track failed images
  const [failedImages, setFailedImages] = useState({});

  // Fetch tourist favorites
  const fetchFavorites = async () => {
    try {
      setLoading(true);
      setError("");

      const token = localStorage.getItem("token");

      const response = await api.get("/favorites/my", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      setFavorites(response.data.favorites || []);
    } catch (err) {
      console.error("Fetch Favorites Error:", err);

      setError(
        err.response?.data?.message ||
          "Failed to load your favorites."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchFavorites();
  }, []);

  // Remove a listing from favorites
  const removeFavorite = async (experienceId) => {
    try {
      setRemovingId(experienceId);
      setError("");

      const token = localStorage.getItem("token");

      await api.delete(`/favorites/${experienceId}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      setFavorites((previous) =>
        previous.filter(
          (item) => String(item.id) !== String(experienceId)
        )
      );
    } catch (err) {
      console.error("Remove Favorite Error:", err);

      setError(
        err.response?.data?.message ||
          "Failed to remove favorite."
      );
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <>
      <Navbar />

      <main className="min-h-screen bg-gray-50 py-10 px-6">
        <div className="max-w-6xl mx-auto">

          {/* Back to Dashboard */}
          <Link
            to="/tourist/dashboard"
            className="inline-flex items-center gap-2 text-green-700 font-medium mb-8 hover:underline"
          >
            <ArrowLeft size={18} />
            Back to Dashboard
          </Link>

          {/* Page Heading */}
          <div className="flex items-center gap-3 mb-3">
            <Heart
              className="text-red-500 fill-red-500"
              size={30}
            />

            <h1 className="text-3xl font-bold text-gray-900">
              My Favorites
            </h1>
          </div>

          <p className="text-gray-500 mb-10">
            Your saved tours and activities, all in one place.
          </p>

          {/* Loading */}
          {loading ? (
            <p className="text-gray-500">
              Loading favorites...
            </p>
          ) : error && favorites.length === 0 ? (
            <div className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl">
              {error}
            </div>
          ) : favorites.length === 0 ? (
            // Empty Favorites
            <div className="bg-white rounded-2xl border p-12 text-center">
              <Heart
                size={48}
                className="text-gray-300 mx-auto mb-4"
              />

              <h2 className="text-xl font-semibold mb-2">
                No favorites yet
              </h2>

              <p className="text-gray-500 mb-6">
                Explore local tours and activities and save
                the ones you love.
              </p>

              <Link
                to="/explore"
                className="inline-block bg-green-700 text-white px-6 py-3 rounded-xl hover:bg-green-800"
              >
                Explore Tours & Activities
              </Link>
            </div>
          ) : (
            <>
              {/* Error message without hiding existing cards */}
              {error && (
                <div
                  role="alert"
                  className="bg-red-50 border border-red-200 text-red-700 p-4 rounded-xl mb-6"
                >
                  {error}
                </div>
              )}

              {/* Favorite Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

                {favorites.map((experience) => {
                  const imageUrl = getImageUrl(
                    experience.image
                  );

                  const imageFailed =
                    failedImages[experience.id];

                  return (
                    <div
                      key={experience.id}
                      className="bg-white rounded-2xl border shadow-sm overflow-hidden hover:shadow-md transition-shadow"
                    >

                      {/* Listing Image */}
                      <div className="w-full h-48 bg-gray-100 flex items-center justify-center">

                        {imageUrl && !imageFailed ? (
                          <img
                            src={imageUrl}
                            alt={experience.title}
                            className="w-full h-full object-contain"
                            loading="lazy"
                            onError={() =>
                              setFailedImages((previous) => ({
                                ...previous,
                                [experience.id]: true,
                              }))
                            }
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-2 text-gray-400">
                            <ImageOff size={36} />

                            <span className="text-sm">
                              Image unavailable
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Listing Information */}
                      <div className="p-5">

                        {/* Title */}
                        <h2 className="text-xl font-bold text-gray-900 mb-3">
                          {experience.title}
                        </h2>

                        {/* Location */}
                        <div className="flex items-center gap-2 text-gray-500 mb-4">
                          <MapPin size={17} />

                          <span>
                            {experience.city ||
                              experience.location}
                          </span>
                        </div>

                        {/* Price */}
                        <p className="text-2xl font-bold text-green-700 mb-5">
                          ₹
                          {Number(
                            experience.price
                          ).toLocaleString("en-IN")}

                          <span className="text-sm font-normal text-gray-500">
                            {" "}/ person
                          </span>
                        </p>

                        {/* Actions */}
                        <div className="flex gap-3">

                          <Link
                            to={`/experience/${experience.id}`}
                            className="flex-1 text-center bg-green-700 text-white py-3 rounded-xl font-semibold hover:bg-green-800"
                          >
                            View Details
                          </Link>

                          <button
                            type="button"
                            onClick={() =>
                              removeFavorite(experience.id)
                            }
                            disabled={
                              removingId === experience.id
                            }
                            className="border border-red-200 text-red-600 px-4 rounded-xl hover:bg-red-50 disabled:opacity-50"
                            title="Remove from favorites"
                            aria-label={`Remove ${experience.title} from favorites`}
                          >
                            <Trash2 size={20} />
                          </button>

                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </main>

      <Footer />
    </>
  );
}

export default MyFavorites;