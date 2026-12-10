import useSignedImage from "../../hooks/useSignedImage";

export default function ItemImage({ image, imagePath, alt = "", className = "" }) {
  const { url, loading, error, onImageError } = useSignedImage(image, imagePath);

  if (loading) {
    return (
      <div className={`w-full h-full bg-surface-container flex items-center justify-center ${className}`}>
        <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }

  if (url && !error) {
    return (
      <img
        src={url}
        alt={alt}
        className={className}
        onError={onImageError}
      />
    );
  }

  return (
    <div className={`w-full h-full bg-surface-container-low flex items-center justify-center text-outline ${className}`}>
      <span className="material-symbols-outlined text-[20px]">image</span>
    </div>
  );
}
