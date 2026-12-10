import { useState } from "react";
import { Link } from "react-router-dom";
import { useAppData } from "../context/AppDataContext";
import { useAuth } from "../context/AuthContext";
import { recoveryLabel } from "../lib/handoverService";
import ItemImage from "../components/common/ItemImage";
import {
  Button,
  EmptyState,
  ItemCard,
  SegmentedControl,
  Skeleton,
  StatusBadge,
} from "../components/ui";

export default function ReportsPage() {
  const { items, dbLoaded, currentUser } = useAppData();
  const { user } = useAuth();
  const [scope, setScope] = useState("mine"); // "mine" | "all"

  const isOwnReport = (item) =>
    item._fromDb
      ? Boolean(user?.id && item.reportedBy === user.id)
      : item.reportedBy === currentUser.name;

  const myReports = items.filter(isOwnReport);
  const displayedReports = scope === "mine" ? myReports : items;

  const statusText = (report) => {
    const stage = recoveryLabel(report.recoveryState);
    if (stage) return stage;
    if (report.status === "Lost") return "Searching";
    if (report.status === "Resolved") return "Returned to owner";
    return "At Security";
  };

  return (
    <div className="w-full max-w-6xl mx-auto px-4 md:px-6 py-6 pb-24 flex flex-col gap-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end gap-4 border-b border-[#2A3656] pb-5">
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-widest text-[#3FD8E8] mb-1">
            Report Directory
          </p>
          <h1 className="font-heading text-[28px] sm:text-[32px] font-bold text-[#EAF0FB] leading-tight">
            {scope === "mine" ? "My Reports" : "All Campus Reports"}
          </h1>
          <p className="text-[15px] text-[#9AA8C3] mt-1">
            {scope === "mine"
              ? "Track lost and found items you reported across campus."
              : "View all campus reports with your submissions labeled clearly."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <Link to="/reports/lost">
            <Button
              variant="secondary"
              size="sm"
              icon={<span className="material-symbols-outlined text-[18px]">search_off</span>}
            >
              Report Lost
            </Button>
          </Link>
          <Link to="/reports/found">
            <Button
              variant="primary"
              size="sm"
              icon={<span className="material-symbols-outlined text-[18px]">where_to_vote</span>}
            >
              Report Found
            </Button>
          </Link>
        </div>
      </div>

      <SegmentedControl
        label="Report ownership scope"
        value={scope}
        onChange={setScope}
        options={[
          { id: "mine", label: `My Reports (${myReports.length})`, icon: "person" },
          { id: "all", label: `All Campus (${items.length})`, icon: "public" },
        ]}
        className="self-start"
      />

      {!dbLoaded ? (
        <div className="flex flex-col gap-3">
          {[1, 2, 3].map((k) => (
            <Skeleton key={k} className="h-20 rounded-[14px]" />
          ))}
        </div>
      ) : displayedReports.length === 0 ? (
        <EmptyState
          icon="assignment"
          title={scope === "mine" ? "No personal reports yet" : "No campus reports found"}
          description={
            scope === "mine"
              ? "Submit a Lost or Found report to begin tracking it here."
              : "Campus reports will appear here as soon as items are submitted."
          }
          action={
            <Link to="/reports/lost">
              <Button variant="primary" size="sm">
                Report an Item
              </Button>
            </Link>
          }
        />
      ) : (
        <>
          {/* Mobile / Tablet Cards */}
          <div className="lg:hidden flex flex-col gap-3">
            {displayedReports.map((report) => {
              const owned = isOwnReport(report);
              return (
                <ItemCard
                  key={report.id}
                  item={report}
                  isOwner={owned}
                  actions={
                    <Link to={`/items/${report.id}`}>
                      <Button variant="secondary" size="sm">
                        Details
                      </Button>
                    </Link>
                  }
                />
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden lg:block rounded-[14px] bg-[#121A2E] border border-[#2A3656] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#2A3656] bg-[#0A1020]/70">
                    <th className="px-5 py-3.5 text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider">
                      Item
                    </th>
                    <th className="px-5 py-3.5 text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider">
                      Type
                    </th>
                    <th className="px-5 py-3.5 text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider">
                      Date
                    </th>
                    <th className="px-5 py-3.5 text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider">
                      Recovery Stage
                    </th>
                    <th className="px-5 py-3.5 text-[12px] font-semibold text-[#9AA8C3] uppercase tracking-wider text-right">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#2A3656]/70">
                  {displayedReports.map((report) => {
                    const owned = isOwnReport(report);
                    return (
                      <tr key={report.id} className="hover:bg-[#1A2440]/50 transition-colors">
                        <td className="px-5 py-4">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-[8px] bg-[#0A1020] border border-[#2A3656] overflow-hidden flex-shrink-0">
                              <ItemImage
                                image={report.image}
                                imagePath={report.image_path}
                                alt={report.name}
                                className="w-full h-full object-cover"
                              />
                            </div>
                            <div className="flex flex-col min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <Link
                                  to={`/items/${report.id}`}
                                  className="font-heading text-[15px] font-semibold text-[#EAF0FB] hover:text-[#5B93FF] truncate transition-colors"
                                >
                                  {report.name}
                                </Link>
                                {owned ? (
                                  <span className="px-2 py-0.5 rounded-full bg-[#2563EB]/20 border border-[#5B93FF]/40 text-[#9FC2FF] text-[11px] font-semibold">
                                    Your report
                                  </span>
                                ) : (
                                  <span className="px-2 py-0.5 rounded-full bg-[#1A2440] text-[#9AA8C3] text-[11px]">
                                    Other user
                                  </span>
                                )}
                              </div>
                              <span className="font-mono text-[12px] text-[#9AA8C3] tabular-nums">
                                {report.tag || report.location}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge status={report.status} />
                        </td>
                        <td className="px-5 py-4 text-[14px] text-[#9AA8C3] tabular-nums">
                          {report.date}
                        </td>
                        <td className="px-5 py-4 text-[14px] text-[#EAF0FB]">
                          {report.recoveryState ? (
                            <StatusBadge status={report.recoveryState} label={statusText(report)} />
                          ) : (
                            statusText(report)
                          )}
                        </td>
                        <td className="px-5 py-4 text-right">
                          <Link
                            to={`/items/${report.id}`}
                            className="inline-flex items-center justify-center min-h-[38px] px-3 rounded-[8px] border border-[#2A3656] bg-[#1A2440] text-[#EAF0FB] hover:border-[#5B93FF] text-[13px] font-semibold whitespace-nowrap transition-colors"
                          >
                            Details
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
