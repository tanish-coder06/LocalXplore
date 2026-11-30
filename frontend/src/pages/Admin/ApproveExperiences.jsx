import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import {
  ArrowLeft,
  CheckCircle,
  XCircle,
  ImageOff,
  MapPin,
  Clock,
  Loader2,
} from "lucide-react";

import Navbar from "../../components/Navbar";
import api from "../../services/api";

// Backend URL for uploaded images
const BACKEND_URL = (
  import.meta.env.VITE_BACKEND_URL || "http://localhost:5000"
).replace(/\/$/, "");

// Convert stored image paths into valid URLs
const getImageUrl = (imagePath) => {
  if (!imagePath) return "";

  if (/^https?:\/\//i.test(imagePath)) {
    return imagePath;
  }

  return `${BACKEND_URL}/${imagePath.replace(/^\/+/, "")}`;
};

function ApproveExperiences() {
  const navigate = useNavigate();

  // Pending listings
  const [experiences, setExperiences] = useState([]);

  // Loading and messages
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // Track currently processed listing
  const [processingId, setProcessingId] = useState(null);

  // Track failed images
  const [failedImages, setFailedImages] = useState({});

  // Automatically clear success message
  useEffect(() => {
    if (!successMessage) return;

    const timer = setTimeout(() => {
      setSuccessMessage("");
    }, 4000);

    return () => clearTimeout(timer);
  }, [successMessage]);

  // Fetch pending listings
  useEffect(() => {
    const fetchPendingExperiences = async () => {
      try {
        setLoading(true);
        setError("");

        const token = localStorage.getItem("token");

        const response = await api.get(
          "/admin/experiences/pending",
          {
            headers: {
              Authorization: `Bearer ${token}`,
            },
          }
        );

        setExperiences(
          response.data.experiences || []
        );
      } catch (err) {
        console.error(
          "Fetch Pending Listings Error:",
          err
        );

        setError(
          err.response?.data?.message ||
            "Failed to load pending listings."
        );
      } finally {
        setLoading(false);
      }
    };

    fetchPendingExperiences();
  }, []);

  // Approve listing
  const handleApprove = async (experienceId) => {
    if (processingId !== null) return;

    try {
      setProcessingId(experienceId);
      setError("");
      setSuccessMessage("");

      const token = localStorage.getItem("token");

      await api.patch(
        `/admin/experiences/${experienceId}/approve`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      // Remove approved listing from pending list
      setExperiences((previous) =>
        previous.filter(
          (experience) =>
            String(experience.id) !== String(experienceId)
        )
      );

      setSuccessMessage(
        "Listing approved successfully!"
      );
    } catch (err) {
      console.error(
        "Approve Listing Error:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Failed to approve listing."
      );
    } finally {
      setProcessingId(null);
    }
  };

  // Reject listing
  const handleReject = async (experienceId) => {
    if (processingId !== null) return;

    const confirmed = window.confirm(
      "Are you sure you want to reject this listing?"
    );

    if (!confirmed) return;

    try {
      setProcessingId(experienceId);
      setError("");
      setSuccessMessage("");

      const token = localStorage.getItem("token");

      await api.patch(
        `/admin/experiences/${experienceId}/reject`,
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      // Remove rejected listing from pending list
      setExperiences((previous) =>
        previous.filter(
          (experience) =>
            String(experience.id) !== String(experienceId)
        )
      );

      setSuccessMessage(
        "Listing rejected successfully!"
      );
    } catch (err) {
      console.error(
        "Reject Listing Error:",
        err
      );

      setError(
        err.response?.data?.message ||
          "Failed to reject listing."
      );
    } finally {
      setProcessingId(null);
    }
  };

  return (
    <>
      <Navbar />

      <main className="min-h-screen bg-gray-50 px-6 py-12">
        <div className="max-w-6xl mx-auto">

          {/* Back Button */}
          <button
            type="button"
            onClick={() =>
              navigate("/admin/dashboard")
            }
            className="flex items-center gap-2 text-green-700 font-medium mb-8 hover:underline"
          >
            <ArrowLeft size={18} />
            Back to Admin Dashboard
          </button>

          {/* Heading */}
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-green-800">
              Approve Listings
            </h1>

            <p className="text-gray-600 mt-2">
              Review listings submitted by guides.
            </p>
          </div>

          {/* Success Message */}
          {successMessage && (
            <div
              role="status"
              className="bg-green-50 text-green-700 border border-green-200 p-4 rounded-lg mb-6"
            >
              {successMessage}
            </div>
          )}

          {/* Error Message */}
          {error && (
            <div
              role="alert"
              className="bg-red-50 text-red-700 border border-red-200 p-4 rounded-lg mb-6"
            >
              {error}
            </div>
          )}

          {/* Loading */}
          {loading && (
            <div className="flex items-center gap-3 text-gray-600">
              <Loader2
                size={20}
                className="animate-spin"
              />
              Loading pending listings...
            </div>
          )}

          {/* No Pending Listings */}
          {!loading &&
            !error &&
            experiences.length === 0 && (
              <div className="bg-white rounded-xl p-10 text-center shadow-sm">
                <CheckCircle
                  size={44}
                  className="text-green-600 mx-auto mb-4"
                />

                <h2 className="text-xl font-semibold text-gray-800">
                  No Pending Listings
                </h2>

                <p className="text-gray-600 mt-3">
                  All submitted listings have been reviewed.
                </p>
              </div>
            )}

          {/* Pending Listings Grid */}
          {!loading && experiences.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

              {experiences.map((experience) => {
                const imageUrl = getImageUrl(
                  experience.image
                );

                const imageFailed =
                  failedImages[experience.id];

                return (
                  <div
                    key={experience.id}
                    className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition-shadow"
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

                      {/* Category and Status */}
                      <div className="flex justify-between items-center mb-3">

                        <span className="text-sm text-gray-500">
                          {experience.category}
                        </span>

                        <span className="bg-yellow-100 text-yellow-800 px-3 py-1 rounded-full text-xs font-semibold">
                          Pending
                        </span>
                      </div>

                      {/* Title */}
                      <h2 className="text-xl font-semibold text-gray-800 mb-3">
                        {experience.title}
                      </h2>

                      {/* Location */}
                      <div className="flex items-start gap-2 text-gray-600 mb-2">
                        <MapPin
                          size={18}
                          className="shrink-0 mt-1"
                        />

                        <span>
                          {experience.location}
                          {experience.city
                            ? `, ${experience.city}`
                            : ""}
                        </span>
                      </div>

                      {/* Duration */}
                      {(experience.duration ||
                        experience.duration_hours != null) && (
                        <div className="flex items-center gap-2 text-gray-600 mb-2">
                          <Clock size={18} />

                          <span>
                            {experience.duration ||
                              `${experience.duration_hours} hours`}
                          </span>
                        </div>
                      )}

                      {/* Price */}
                      <p className="text-green-700 font-bold text-lg mt-4">
                        ₹
                        {Number(
                          experience.price
                        ).toLocaleString("en-IN")}
                      </p>

                      {/* Guide Information */}
                      <div className="border-t border-gray-100 mt-4 pt-4">

                        <p className="text-sm text-gray-700">
                          <strong>Guide:</strong>{" "}
                          {experience.guide_name || "Not available"}
                        </p>

                        <p className="text-sm text-gray-600 mt-1 break-words">
                          <strong>Email:</strong>{" "}
                          {experience.guide_email || "Not available"}
                        </p>
                      </div>

                      {/* Description */}
                      {experience.description && (
                        <p className="text-gray-600 text-sm mt-4">
                          {experience.description}
                        </p>
                      )}

                      {/* Admin Actions */}
                      <div className="flex gap-3 mt-6">

                        {/* Approve */}
                        <button
                          type="button"
                          onClick={() =>
                            handleApprove(experience.id)
                          }
                          disabled={processingId !== null}
                          className="flex-1 flex items-center justify-center gap-2 bg-green-700 text-white py-2 px-4 rounded-lg font-medium hover:bg-green-800 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {processingId === experience.id ? (
                            <>
                              <Loader2
                                size={17}
                                className="animate-spin"
                              />
                              Processing...
                            </>
                          ) : (
                            <>
                              <CheckCircle size={17} />
                              Approve
                            </>
                          )}
                        </button>

                        {/* Reject */}
                        <button
                          type="button"
                          onClick={() =>
                            handleReject(experience.id)
                          }
                          disabled={processingId !== null}
                          className="flex-1 flex items-center justify-center gap-2 bg-red-600 text-white py-2 px-4 rounded-lg font-medium hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {processingId === experience.id ? (
                            <>
                              <Loader2
                                size={17}
                                className="animate-spin"
                              />
                              Processing...
                            </>
                          ) : (
                            <>
                              <XCircle size={17} />
                              Reject
                            </>
                          )}
                        </button>

                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </>
  );
}

export default ApproveExperiences;