import { Link } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import { isSecurityOrAdminRole } from "../../lib/roleUtils";
import { Button, ItemCard } from "../ui";

export default function FeedCard({
  item,
  selected = false,
  onClickFocus,
  onHover = null,
}) {
  const { user, profile } = useAuth();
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
    <ItemCard
      item={item}
      isOwner={isOwner}
      selected={selected || Boolean(item.highlighted)}
      onHover={onHover}
      actions={
        <>
          {canClaim && (
            <Link
              to={`/claims?itemId=${encodeURIComponent(item.id)}`}
              className="min-h-[44px] px-3.5 py-2 rounded-[8px] bg-[#2563EB] text-white hover:bg-[#1D4ED8] text-[14px] font-semibold inline-flex items-center gap-1.5 transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                verified
              </span>
              <span>Claim</span>
            </Link>
          )}
          <Link
            to={`/items/${item.id}`}
            className="min-h-[44px] px-3.5 py-2 rounded-[8px] bg-[#1A2440] border border-[#2A3656] hover:border-[#5B93FF]/60 text-[14px] font-semibold text-[#EAF0FB] inline-flex items-center gap-1.5 transition-colors"
          >
            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
              visibility
            </span>
            <span>Details</span>
          </Link>
          {onClickFocus && (
            <Button
              variant={selected || item.highlighted ? "cyan" : "secondary"}
              size="sm"
              onClick={() => onClickFocus(item.id)}
              aria-pressed={selected || Boolean(item.highlighted)}
              icon={
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  my_location
                </span>
              }
            >
              {selected || item.highlighted ? "Focused" : "Focus"}
            </Button>
          )}
        </>
      }
    />
  );
}
