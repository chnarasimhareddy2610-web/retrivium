import ReportForm from "../components/ReportForm";
import { useAppData } from "../context/AppDataContext";
import { useAuth } from "../context/AuthContext";
import { createReport, normalizeDbItem } from "../lib/itemService";

export default function ReportFormPage({ mode = "Lost" }) {
  const { addDbItem } = useAppData();
  const { user } = useAuth();

  const handleSubmit = async ({
    name,
    location,
    description,
    status,
    category,
    imageFile,
    latitude,
    longitude,
    zone,
  }) => {
    const row = await createReport({
      userId: user.id,
      name,
      location,
      description,
      status,
      category,
      imageFile: imageFile || null,
      latitude: latitude ?? null,
      longitude: longitude ?? null,
      zone: zone || null,
    });
    const normalized = normalizeDbItem(row);
    addDbItem(normalized);
    return normalized;
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-4 md:px-6 py-6 pb-24">
      <ReportForm key={mode} onSubmit={handleSubmit} defaultStatus={mode} />
    </div>
  );
}
