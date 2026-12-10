import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { isSecurityOrAdminRole } from "../../lib/roleUtils";
import ItemImage from "../common/ItemImage";
import { StatusBadge } from "../ui";

/**
 * Mobile bottom sheet displaying the selected map item in Browse Map mode.
 */
export default function ItemOverlaySheet({ item, onClose }) {
  const { user, profile } = useAuth();
  if (!item) return null;

  const userRole = profile?.role || user?.role || user?.user_metadata?.role;
  const isSecurity = isSecurityOrAdminRole(userRole);
  const isOwner = Boolean(user?.id && item.reportedBy && item.reportedBy === user.id);
  const canClaim =
    !isSecurity &&
    !isOwner &&
    item._fromDb &&
    item.status === "Found" &&
    item.recoveryState !== "handed_over" &&
    item.recoveryState !== "claim_approved";

  return (
    <div className="lg:hidden fixed inset-x-3 bottom-20 z-[1100]">
      <div
        role="region"
        aria-label={`Selected report: ${item.name}`}
        className="rounded-[22px] bg-[#121A2E]/95 backdrop-blur-xl border border-[#2A3656] shadow-2xl p-4 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <StatusBadge status={item.status} />
            {item.tag && (
              <span className="font-mono text-[13px] text-[#9AA8C3]">{item.tag}</span>
            )}
            {item.recoveryState && <StatusBadge status={item.recoveryState} />}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close selected item sheet"
            className="min-w-[44px] min-h-[44px] -mr-2 -my-2 flex items-center justify-center rounded-[8px] text-[#9AA8C3] hover:bg-[#1A2440] hover:text-[#EAF0FB] transition-colors cursor-pointer flex-shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <div className="flex items-start gap-3 min-w-0">
          <div className="w-16 h-16 rounded-[8px] bg-[#0A1020] border border-[#2A3656] overflow-hidden flex-shrink-0">
            <ItemImage
              image={item.image}
              imagePath={item.image_path}
              alt={item.name}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="min-w-0 flex-1">
            <h3 className="font-heading text-[16px] font-semibold text-[#EAF0FB] truncate">
              {item.name}
            </h3>
            <p className="text-[14px] text-[#9AA8C3] truncate">
              {item.location}
              {item.zone ? ` · ${item.zone}` : ""}
            </p>
            {item.custody && (
              <p className="text-[13px] text-[#2FBF8A] font-medium mt-0.5 truncate">
                {item.custody}
              </p>
            )}
          </div>
        </div>

        <div className={`grid gap-2 ${canClaim ? "grid-cols-2" : "grid-cols-1"}`}>
          {canClaim && (
            <Link
              to={`/claims?itemId=${encodeURIComponent(item.id)}`}
              className="min-h-[44px] px-3.5 py-2 rounded-[8px] bg-[#2563EB] text-white hover:bg-[#1D4ED8] text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                verified
              </span>
              <span>Claim Item</span>
            </Link>
          )}
          <Link
            to={`/items/${item.id}`}
            className="min-h-[44px] px-3.5 py-2 rounded-[8px] bg-[#1A2440] border border-[#2A3656] text-[#EAF0FB] hover:border-[#5B93FF]/60 text-[14px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              visibility
            </span>
            <span>View Details</span>
          </Link>
        </div>
      </div>
    </div>
  );
}
