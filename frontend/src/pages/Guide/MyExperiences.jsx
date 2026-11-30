import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Navbar from "../../components/Navbar";
import api from "../../services/api";

// Resolve uploaded image paths against the backend server
const getImageUrl = (imagePath) => {
    if (!imagePath) {
        return null;
    }

    // Existing externally hosted images
    if (
        imagePath.startsWith("http://") ||
        imagePath.startsWith("https://")
    ) {
        return imagePath;
    }

    // Images uploaded to the LocalXplore backend
    const backendUrl =
        import.meta.env.VITE_BACKEND_URL ||
        "http://localhost:5000";

    return `${backendUrl.replace(/\/$/, "")}/${imagePath.replace(/^\//, "")}`;
};

function MyExperiences() {
    const navigate = useNavigate();

    // Store listings received from the backend
    const [experiences, setExperiences] = useState([]);

    // Track loading and error states
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    // Track which listing is being deleted
    const [deletingId, setDeletingId] = useState(null);

    // Fetch listings when the page opens
    useEffect(() => {
        const fetchMyExperiences = async () => {
            try {
                const token = localStorage.getItem("token");

                // Fetch listings belonging to the logged-in guide
                const response = await api.get("/experiences/my", {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                });

                setExperiences(response.data.experiences || []);
                setError("");
            } catch (err) {
                console.error("Fetch My Listings Error:", err);

                setError(
                    err.response?.data?.message ||
                    "Failed to load your listings."
                );
            } finally {
                setLoading(false);
            }
        };

        fetchMyExperiences();
    }, []);

    // Deactivate a listing created by the logged-in guide
    const handleDeactivate = async (experienceId) => {
        const confirmed = window.confirm(
            "Are you sure you want to deactivate this listing?"
        );

        if (!confirmed) {
            return;
        }

        try {
            const token = localStorage.getItem("token");

            // Call existing deactivate API
            await api.patch(
                `/experiences/${experienceId}/deactivate`,
                {},
                {
                    headers: {
                        Authorization: `Bearer ${token}`,
                    },
                }
            );

            // Update listing status locally
            setExperiences((previousExperiences) =>
                previousExperiences.map((experience) =>
                    experience.id === experienceId
                        ? { ...experience, status: "inactive" }
                        : experience
                )
            );

            setError("");

            alert("Listing deactivated successfully!");
        } catch (err) {
            console.error("Deactivate Listing Error:", err);

            alert(
                err.response?.data?.message ||
                "Failed to deactivate listing."
            );
        }
    };

    // Delete a listing created by the logged-in guide
    const handleDelete = async (experienceId) => {
        const confirmed = window.confirm(
            "Are you sure you want to permanently delete this listing? This action cannot be undone."
        );

        if (!confirmed) {
            return;
        }

        try {
            // Disable the Delete button while processing
            setDeletingId(experienceId);

            const token = localStorage.getItem("token");

            // Call backend DELETE API
            await api.delete(`/experiences/${experienceId}`, {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });

            // Remove listing from the displayed list
            setExperiences((previousExperiences) =>
                previousExperiences.filter(
                    (experience) => experience.id !== experienceId
                )
            );

            setError("");

            alert("Listing deleted successfully!");
        } catch (err) {
            console.error("Delete Listing Error:", err);

            // Backend may reject deletion if bookings/reviews exist
            alert(
                err.response?.data?.message ||
                "Failed to delete listing. Please try again."
            );
        } finally {
            setDeletingId(null);
        }
    };

    // Return a badge style based on listing status
    const getStatusStyle = (status) => {
        switch (status) {
            case "pending":
                return "bg-yellow-100 text-yellow-800";

            case "active":
                return "bg-green-100 text-green-800";

            case "inactive":
                return "bg-gray-100 text-gray-700";

            case "rejected":
                return "bg-red-100 text-red-700";

            default:
                return "bg-gray-100 text-gray-700";
        }
    };

    return (
        <>
            <Navbar />

            <div className="min-h-screen bg-gray-50 px-6 py-12">
                <div className="max-w-6xl mx-auto">

                    {/* Page Heading */}
                    <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
                        <div>
                            <h1 className="text-3xl font-bold text-green-800">
                                My Listings
                            </h1>

                            <p className="text-gray-600 mt-2">
                                View and manage the tours and activities you have submitted.
                            </p>
                        </div>

                        {/* Create Listing Button */}
                        <button
                            type="button"
                            onClick={() => navigate("/guide/create-experience")}
                            className="bg-green-700 text-white px-5 py-3 rounded-lg hover:bg-green-800 transition"
                        >
                            + Create Listing
                        </button>
                    </div>

                    {/* Back to Dashboard */}
                    <button
                        type="button"
                        onClick={() => navigate("/guide/dashboard")}
                        className="text-green-700 font-medium mb-8 hover:underline"
                    >
                        ← Back to Dashboard
                    </button>

                    {/* Loading */}
                    {loading && (
                        <p className="text-gray-600">
                            Loading your listings...
                        </p>
                    )}

                    {/* Error */}
                    {!loading && error && (
                        <div className="bg-red-50 text-red-700 border border-red-200 p-4 rounded-lg mb-6">
                            {error}
                        </div>
                    )}

                    {/* No Listings */}
                    {!loading && !error && experiences.length === 0 && (
                        <div className="bg-white rounded-xl p-10 text-center shadow-sm">
                            <h2 className="text-xl font-semibold text-gray-800">
                                No Listings Yet
                            </h2>

                            <p className="text-gray-600 mt-3">
                                You haven't submitted any listings yet.
                            </p>

                            <button
                                type="button"
                                onClick={() => navigate("/guide/create-experience")}
                                className="mt-6 bg-green-700 text-white px-6 py-3 rounded-lg hover:bg-green-800"
                            >
                                Create Your First Listing
                            </button>
                        </div>
                    )}

                    {/* Listings Grid */}
                    {!loading && experiences.length > 0 && (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">

                            {experiences.map((experience) => (
                                <div
                                    key={experience.id}
                                    className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden hover:shadow-md transition"
                                >

                                    {/* Listing Image */}
                                    {experience.image ? (
                                        <img
                                            src={getImageUrl(experience.image)}
                                            alt={experience.title}
                                            className="w-full h-48 object-cover"
                                            onError={(e) => {
                                                console.error(
                                                    "Failed to load listing image:",
                                                    e.currentTarget.src
                                                );

                                                e.currentTarget.style.display = "none";
                                            }}
                                        />
                                    ) : (
                                        <div className="w-full h-48 bg-green-50 flex items-center justify-center">
                                            <span className="text-green-700 font-medium">
                                                LocalXplore Listing
                                            </span>
                                        </div>
                                    )}

                                    {/* Listing Information */}
                                    <div className="p-5">

                                        {/* Category and Status */}
                                        <div className="flex justify-between items-start gap-3 mb-3">
                                            <span className="text-sm text-gray-500">
                                                {experience.category}
                                            </span>

                                            <span
                                                className={`px-3 py-1 rounded-full text-xs font-semibold capitalize ${getStatusStyle(
                                                    experience.status
                                                )}`}
                                            >
                                                {experience.status}
                                            </span>
                                        </div>

                                        {/* Listing Title */}
                                        <h2 className="text-xl font-semibold text-gray-800 mb-2">
                                            {experience.title}
                                        </h2>

                                        {/* Location */}
                                        <p className="text-gray-600 mb-2">
                                            📍 {experience.location}, {experience.city}
                                        </p>

                                        {/* Duration */}
                                        {experience.duration && (
                                            <p className="text-gray-600 mb-2">
                                                ⏱ {experience.duration}
                                            </p>
                                        )}

                                        {/* Price */}
                                        <p className="text-green-700 font-bold text-lg mt-4">
                                            ₹
                                            {Number(experience.price).toLocaleString(
                                                "en-IN"
                                            )}
                                        </p>

                                        {/* Edit Listing Button */}
                                        <button
                                            type="button"
                                            onClick={() =>
                                                navigate(
                                                    `/guide/edit-experience/${experience.id}`
                                                )
                                            }
                                            className="mt-4 w-full bg-green-700 text-white py-2.5 rounded-lg font-medium hover:bg-green-800 transition"
                                        >
                                            Edit Listing
                                        </button>

                                        {/* Deactivate Listing Button */}
                                        {["pending", "active"].includes(
                                            experience.status
                                        ) && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        handleDeactivate(experience.id)
                                                    }
                                                    disabled={deletingId === experience.id}
                                                    className="mt-3 w-full bg-yellow-600 text-white py-2.5 rounded-lg font-medium hover:bg-yellow-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                                                >
                                                    Deactivate Listing
                                                </button>
                                            )}

                                        {/* Delete Listing Button */}
                                        <button
                                            type="button"
                                            onClick={() =>
                                                handleDelete(experience.id)
                                            }
                                            disabled={deletingId !== null}
                                            className="mt-3 w-full bg-red-600 text-white py-2.5 rounded-lg font-medium hover:bg-red-700 transition disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            {deletingId === experience.id
                                                ? "Deleting..."
                                                : "Delete Listing"}
                                        </button>

                                        {/* Approval Information */}
                                        {experience.status === "pending" && (
                                            <p className="text-sm text-yellow-700 mt-3">
                                                Awaiting admin approval.
                                            </p>
                                        )}

                                        {experience.status === "rejected" && (
                                            <p className="text-sm text-red-700 mt-3">
                                                This listing was not approved.
                                            </p>
                                        )}

                                    </div>
                                </div>
                            ))}

                        </div>
                    )}

                </div>
            </div>
        </>
    );
}

export default MyExperiences;