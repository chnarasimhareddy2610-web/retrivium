import { ApiError } from "./apiClient";

/**
 * Temporary Frontend Demo Mode.
 *
 * Strictly gated on Vite development mode (`import.meta.env.DEV === true`) AND
 * `VITE_DEMO_MODE === "true"`. Production builds always evaluate this to false.
 */
export const IS_DEMO_MODE =
  Boolean(import.meta.env.DEV) && import.meta.env.VITE_DEMO_MODE === "true";

export const DEMO_RAW_USER = Object.freeze({
  id: "66f000000000000000000001",
  email: "aarav.sharma@campus.edu",
  fullName: "Aarav Sharma",
  studentId: "STU-2026-0142",
  department: "Computer Science & Engineering",
  year: "3rd Year",
  phone: "+91 98765 43210",
  avatarUrl: null,
  role: "student",
  createdAt: "2026-09-01T09:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
});

export const DEMO_SECURITY_USER = Object.freeze({
  id: "66f000000000000000000088",
  email: "security.desk@campus.edu",
  fullName: "Vikram Nair (Security Desk)",
  studentId: "SEC-2026-0008",
  department: "Campus Security Office",
  year: "Security Staff",
  phone: "+91 98765 00104",
  avatarUrl: null,
  role: "security",
  createdAt: "2026-08-15T08:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
});

export const DEMO_ADMIN_USER = Object.freeze({
  id: "66f000000000000000000089",
  email: "admin.portal@campus.edu",
  fullName: "Meera Kulkarni (Campus Admin)",
  studentId: "ADM-2026-0001",
  department: "Campus Administration",
  year: "Administrator",
  phone: "+91 98765 00001",
  avatarUrl: null,
  role: "admin",
  createdAt: "2026-08-01T08:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
});

export const DEMO_PERSONAS = Object.freeze({
  student: DEMO_RAW_USER,
  security: DEMO_SECURITY_USER,
  admin: DEMO_ADMIN_USER,
});

const DEMO_ROLE_STORAGE_KEY = "retrivium_demo_role";

function normalizeDemoRoleKey(role) {
  const value = String(role || "").toLowerCase().trim();
  if (value === "security" || value === "admin" || value === "student") {
    return value;
  }
  return "student";
}

function readStoredDemoRole() {
  if (!IS_DEMO_MODE) return "student";
  try {
    return normalizeDemoRoleKey(window.sessionStorage.getItem(DEMO_ROLE_STORAGE_KEY));
  } catch {
    return "student";
  }
}

let activeDemoRole = readStoredDemoRole();

export function getActiveDemoRole() {
  return IS_DEMO_MODE ? activeDemoRole : "student";
}

export function getActiveDemoUser() {
  if (!IS_DEMO_MODE) return DEMO_RAW_USER;
  return DEMO_PERSONAS[activeDemoRole] || DEMO_RAW_USER;
}

export function setActiveDemoRole(role) {
  const nextRole = normalizeDemoRoleKey(role);
  activeDemoRole = nextRole;
  if (IS_DEMO_MODE) {
    try {
      window.sessionStorage.setItem(DEMO_ROLE_STORAGE_KEY, nextRole);
    } catch {
      // Ignore storage unavailability in restricted browser contexts.
    }
  }
  return getActiveDemoUser();
}

const INITIAL_DEMO_ITEMS = [
  {
    id: "66f100000000000000000001",
    referenceTag: "REP-4182",
    name: "Sony WH-1000XM5 Wireless Headphones",
    description: "Matte black over-ear headphones in a grey fabric zip case with a silver college sticker inside.",
    category: "Electronics",
    status: "lost",
    location: "CS Block Lab 3",
    zone: "CS Block",
    imagePublicId: null,
    latitude: 12.93535,
    longitude: 77.61172,
    recoveryState: null,
    custodyInfo: null,
    resolvedAt: null,
    createdAt: "2026-12-08T14:20:00.000Z",
    updatedAt: "2026-12-08T14:20:00.000Z",
    reporterId: DEMO_RAW_USER.id,
  },
  {
    id: "66f100000000000000000002",
    referenceTag: "REC-7304",
    name: "Black Over-Ear Sony Headphones",
    description: "Found near the 2nd floor corridor benches in CS Block inside a grey carry case.",
    category: "Electronics",
    status: "found",
    location: "CS Block 2nd Floor Corridor",
    zone: "CS Block",
    imagePublicId: null,
    latitude: 12.93545,
    longitude: 77.61188,
    recoveryState: "at_security",
    custodyInfo: "Held at Security Desk",
    resolvedAt: null,
    createdAt: "2026-12-08T16:45:00.000Z",
    updatedAt: "2026-12-08T16:45:00.000Z",
    reporterId: "66f000000000000000000099",
  },
  {
    id: "66f100000000000000000003",
    referenceTag: "REC-5910",
    name: "Silver Dell USB-C 65W Laptop Charger",
    description: "Left plugged into an outlet at Reading Hall Table 4.",
    category: "Electronics",
    status: "found",
    location: "Central Library Reading Hall",
    zone: "Central Library",
    imagePublicId: null,
    latitude: 12.93452,
    longitude: 77.61024,
    recoveryState: "at_security",
    custodyInfo: "Held at Security Desk",
    resolvedAt: null,
    createdAt: "2026-12-07T11:15:00.000Z",
    updatedAt: "2026-12-07T11:15:00.000Z",
    reporterId: "66f000000000000000000098",
  },
  {
    id: "66f100000000000000000004",
    referenceTag: "REC-2249",
    name: "Brown Leather Bifold Wallet",
    description: "Turned in at the Auditorium front desk after the morning seminar.",
    category: "Wallet",
    status: "found",
    location: "Auditorium Main Lobby",
    zone: "Auditorium",
    imagePublicId: null,
    latitude: null,
    longitude: null,
    recoveryState: "at_security",
    custodyInfo: "Held at Security Desk",
    resolvedAt: null,
    createdAt: "2026-12-06T10:30:00.000Z",
    updatedAt: "2026-12-06T10:30:00.000Z",
    reporterId: "66f000000000000000000097",
  },
  {
    id: "66f100000000000000000005",
    referenceTag: "REC-8812",
    name: "Casio fx-991EX Scientific Calculator",
    description: "Found in Hostel Block B common study room with initials on the back cover.",
    category: "Accessories",
    status: "found",
    location: "Hostel Block B Study Room",
    zone: "Hostels",
    imagePublicId: null,
    latitude: null,
    longitude: null,
    recoveryState: "claim_approved",
    custodyInfo: "Ready for handover at Security Desk",
    resolvedAt: null,
    createdAt: "2026-12-05T18:05:00.000Z",
    updatedAt: "2026-12-06T09:15:00.000Z",
    reporterId: "66f000000000000000000096",
  },
  {
    id: "66f100000000000000000006",
    referenceTag: "REC-6401",
    name: "Insulated Steel Water Bottle (Navy)",
    description: "750ml navy bottle left near the Main Canteen billing counter.",
    category: "Other",
    status: "found",
    location: "Main Canteen Billing Counter",
    zone: "Main Canteen",
    imagePublicId: null,
    latitude: 12.93382,
    longitude: 77.61104,
    recoveryState: "at_security",
    custodyInfo: "Held at Security Desk",
    resolvedAt: null,
    createdAt: "2026-12-07T13:10:00.000Z",
    updatedAt: "2026-12-07T13:10:00.000Z",
    reporterId: DEMO_RAW_USER.id,
  },
  {
    id: "66f100000000000000000007",
    referenceTag: "REP-3095",
    name: "Black Umbrella with Wooden Handle",
    description: "Compact foldable umbrella forgotten by the outdoor seating area.",
    category: "Accessories",
    status: "lost",
    location: "Main Canteen Patio",
    zone: "Main Canteen",
    imagePublicId: null,
    latitude: null,
    longitude: null,
    recoveryState: null,
    custodyInfo: null,
    resolvedAt: null,
    createdAt: "2026-12-06T17:40:00.000Z",
    updatedAt: "2026-12-06T17:40:00.000Z",
    reporterId: "66f000000000000000000095",
  },
  {
    id: "66f100000000000000000008",
    referenceTag: "REP-1174",
    name: "Campus Library Smart ID Card",
    description: "Blue lanyard with student library card.",
    category: "Documents",
    status: "resolved",
    location: "Central Library 1st Floor",
    zone: "Central Library",
    imagePublicId: null,
    latitude: null,
    longitude: null,
    recoveryState: "handed_over",
    custodyInfo: "Returned to owner",
    resolvedAt: "2026-12-04T15:30:00.000Z",
    createdAt: "2026-12-03T09:50:00.000Z",
    updatedAt: "2026-12-04T15:30:00.000Z",
    reporterId: DEMO_RAW_USER.id,
  },
];

const INITIAL_DEMO_CLAIMS = [
  {
    id: "66f200000000000000000001",
    itemId: "66f100000000000000000004",
    claimantId: DEMO_RAW_USER.id,
    status: "pending",
    notes: JSON.stringify({
      notes: "Brown leather bifold with a faded campus crest embossed on the inside flap and two metro cards.",
      distinguishingFeatures: "Small ink smudge near the coin pocket snap.",
      knownContents: "Metro card ending 4491, library slip, ₹150 cash.",
      contextDetails: "Attended the 10 AM AI seminar in the Auditorium front row.",
    }),
    rejectionReason: null,
    reviewedBy: null,
    reviewedAt: null,
    createdAt: "2026-12-07T09:20:00.000Z",
    updatedAt: "2026-12-07T09:20:00.000Z",
    item: {
      id: "66f100000000000000000004",
      name: "Brown Leather Bifold Wallet",
      category: "Wallet",
      status: "found",
      location: "Auditorium Main Lobby",
      imagePublicId: null,
      recoveryState: "at_security",
    },
    claimant: {
      id: DEMO_RAW_USER.id,
      email: DEMO_RAW_USER.email,
      fullName: DEMO_RAW_USER.fullName,
      studentId: DEMO_RAW_USER.studentId,
      department: DEMO_RAW_USER.department,
      year: DEMO_RAW_USER.year,
      phone: DEMO_RAW_USER.phone,
      role: DEMO_RAW_USER.role,
    },
    reviewedByUser: null,
  },
  {
    id: "66f200000000000000000002",
    itemId: "66f100000000000000000005",
    claimantId: DEMO_RAW_USER.id,
    status: "approved",
    notes: JSON.stringify({
      notes: "Casio fx-991EX with my initials 'AS' etched on the slide-on protective lid and a cracked corner.",
      distinguishingFeatures: "Blue sticky dot on the back battery cover.",
      knownContents: null,
      contextDetails: "Left in Hostel Block B study room on Thursday evening.",
    }),
    rejectionReason: null,
    reviewedBy: "66f000000000000000000088",
    reviewedAt: "2026-12-06T09:15:00.000Z",
    createdAt: "2026-12-05T20:10:00.000Z",
    updatedAt: "2026-12-06T09:15:00.000Z",
    item: {
      id: "66f100000000000000000005",
      name: "Casio fx-991EX Scientific Calculator",
      category: "Accessories",
      status: "found",
      location: "Hostel Block B Study Room",
      imagePublicId: null,
      recoveryState: "claim_approved",
    },
    claimant: {
      id: DEMO_RAW_USER.id,
      email: DEMO_RAW_USER.email,
      fullName: DEMO_RAW_USER.fullName,
      studentId: DEMO_RAW_USER.studentId,
      department: DEMO_RAW_USER.department,
      year: DEMO_RAW_USER.year,
      phone: DEMO_RAW_USER.phone,
      role: DEMO_RAW_USER.role,
    },
    reviewedByUser: null,
  },
  {
    id: "66f200000000000000000003",
    itemId: "66f100000000000000000003",
    claimantId: DEMO_RAW_USER.id,
    status: "rejected",
    notes: JSON.stringify({
      notes: "65W Dell USB-C adapter with wrapped Velcro strap around the power cord.",
      distinguishingFeatures: "Minor scuff on the glossy top edge.",
      knownContents: null,
      contextDetails: "Used in Reading Hall around 11 AM.",
    }),
    rejectionReason: "The serial label prefix on the found adapter did not match the details provided.",
    reviewedBy: "66f000000000000000000088",
    reviewedAt: "2026-12-07T16:00:00.000Z",
    createdAt: "2026-12-07T12:30:00.000Z",
    updatedAt: "2026-12-07T16:00:00.000Z",
    item: {
      id: "66f100000000000000000003",
      name: "Silver Dell USB-C 65W Laptop Charger",
      category: "Electronics",
      status: "found",
      location: "Central Library Reading Hall",
      imagePublicId: null,
      recoveryState: "at_security",
    },
    claimant: {
      id: DEMO_RAW_USER.id,
      email: DEMO_RAW_USER.email,
      fullName: DEMO_RAW_USER.fullName,
      studentId: DEMO_RAW_USER.studentId,
      department: DEMO_RAW_USER.department,
      year: DEMO_RAW_USER.year,
      phone: DEMO_RAW_USER.phone,
      role: DEMO_RAW_USER.role,
    },
    reviewedByUser: null,
  },
  {
    id: "66f200000000000000000004",
    itemId: "66f100000000000000000002",
    claimantId: DEMO_RAW_USER.id,
    status: "pending",
    notes: JSON.stringify({
      notes: "Matte black Sony WH-1000XM5 over-ear headphones stored inside a grey fabric zip carry case.",
      distinguishingFeatures: "Silver college sticker affixed to the inside lid of the grey carry case.",
      knownContents: "Short USB-C charging cable and 3.5mm audio cable tucked in the inner mesh pocket.",
      contextDetails: "Left near CS Block Lab 3 / 2nd floor corridor benches after the afternoon lab session.",
    }),
    rejectionReason: null,
    reviewedBy: null,
    reviewedAt: null,
    createdAt: "2026-12-08T18:10:00.000Z",
    updatedAt: "2026-12-08T18:10:00.000Z",
    item: {
      id: "66f100000000000000000002",
      name: "Black Over-Ear Sony Headphones",
      category: "Electronics",
      status: "found",
      location: "CS Block 2nd Floor Corridor",
      imagePublicId: null,
      recoveryState: "at_security",
    },
    claimant: {
      id: DEMO_RAW_USER.id,
      email: DEMO_RAW_USER.email,
      fullName: DEMO_RAW_USER.fullName,
      studentId: DEMO_RAW_USER.studentId,
      department: DEMO_RAW_USER.department,
      year: DEMO_RAW_USER.year,
      phone: DEMO_RAW_USER.phone,
      role: DEMO_RAW_USER.role,
    },
    reviewedByUser: null,
  },
];

const INITIAL_DEMO_NOTIFICATIONS = [
  {
    id: "66f300000000000000000001",
    type: "claim_approved",
    title: "Ownership Claim Approved",
    message:
      "Your claim for Casio fx-991EX Scientific Calculator has been approved. Visit the Security Desk (Rm 104) with your student ID for handover.",
    relatedItemId: "66f100000000000000000005",
    relatedClaimId: "66f200000000000000000002",
    readAt: null,
    isRead: false,
    createdAt: "2026-12-08T09:15:00.000Z",
    updatedAt: "2026-12-08T09:15:00.000Z",
  },
  {
    id: "66f300000000000000000002",
    type: "claim_rejected",
    title: "Claim Requires Additional Verification",
    message:
      "Your claim for Silver Dell USB-C 65W Laptop Charger was not approved. Review Security Desk feedback on the Claims page.",
    relatedItemId: "66f100000000000000000003",
    relatedClaimId: "66f200000000000000000003",
    readAt: null,
    isRead: false,
    createdAt: "2026-12-07T16:05:00.000Z",
    updatedAt: "2026-12-07T16:05:00.000Z",
  },
  {
    id: "66f300000000000000000003",
    type: "item_report_received",
    title: "Report Logged Successfully",
    message:
      "Your lost-item report for Sony WH-1000XM5 Wireless Headphones (REP-4182) is now active on the campus feed.",
    relatedItemId: "66f100000000000000000001",
    relatedClaimId: null,
    readAt: "2026-12-08T14:25:00.000Z",
    isRead: true,
    createdAt: "2026-12-08T14:20:00.000Z",
    updatedAt: "2026-12-08T14:25:00.000Z",
  },
];

let demoItems = INITIAL_DEMO_ITEMS.map((item) => ({ ...item }));
let demoClaims = INITIAL_DEMO_CLAIMS.map((claim) => ({
  ...claim,
  item: claim.item ? { ...claim.item } : null,
  claimant: claim.claimant ? { ...claim.claimant } : null,
  reviewedByUser: claim.reviewedByUser ? { ...claim.reviewedByUser } : null,
}));
let demoNotifications = INITIAL_DEMO_NOTIFICATIONS.map((n) => ({
  ...n,
  userId: DEMO_RAW_USER.id,
}));
let demoHandovers = [];
let demoSeq = 100;

function nextDemoId(prefix) {
  demoSeq += 1;
  return `${prefix}${String(demoSeq).padStart(16, "0")}`;
}

function isDemoStaffRole(role) {
  return role === "security" || role === "admin";
}

function requireDemoStaffUser() {
  const activeUser = getActiveDemoUser();
  if (!isDemoStaffRole(activeUser.role)) {
    throw new ApiError("Only Security Desk or Admin users can perform this action.", {
      status: 403,
      code: "INSUFFICIENT_ROLE",
    });
  }
  return activeUser;
}

function cloneDemoClaim(claim) {
  return {
    ...claim,
    item: claim.item ? { ...claim.item } : null,
    claimant: claim.claimant ? { ...claim.claimant } : null,
    reviewedByUser: claim.reviewedByUser ? { ...claim.reviewedByUser } : null,
  };
}

function cloneDemoHandover(handover) {
  return {
    ...handover,
    receiver: handover.receiver ? { ...handover.receiver } : null,
    performer: handover.performer ? { ...handover.performer } : null,
  };
}

function syncDemoClaimItemSnapshots(itemId, itemUpdates) {
  demoClaims = demoClaims.map((claim) => {
    if (claim.itemId !== itemId || !claim.item) return claim;
    return {
      ...claim,
      item: {
        ...claim.item,
        ...itemUpdates,
      },
    };
  });
}

function pushDemoNotification({
  userId,
  type,
  title,
  message,
  relatedItemId = null,
  relatedClaimId = null,
}) {
  if (!userId) return;
  const now = new Date().toISOString();
  const note = {
    id: nextDemoId("66f30000"),
    userId,
    type,
    title,
    message,
    relatedItemId,
    relatedClaimId,
    readAt: null,
    isRead: false,
    createdAt: now,
    updatedAt: now,
  };
  demoNotifications = [note, ...demoNotifications];
}

export function getDemoItems() {
  return demoItems.map((item) => ({ ...item }));
}

export function getDemoItemById(id) {
  const found = demoItems.find((item) => item.id === id);
  if (!found) {
    throw new ApiError("Item not found.", { status: 404, code: "NOT_FOUND" });
  }
  const activeUser = getActiveDemoUser();
  if (!isDemoStaffRole(activeUser.role) && found.reporterId !== activeUser.id) {
    const { reporterId: _omitted, ...withoutReporter } = found;
    void _omitted;
    return withoutReporter;
  }
  return { ...found };
}

export function createDemoItem(itemData = {}) {
  const activeUser = getActiveDemoUser();
  const status = (itemData.status || "lost").toLowerCase();
  const prefix = status === "found" ? "REC" : "REP";
  const tagNum = Math.floor(1000 + Math.random() * 9000);
  const now = new Date().toISOString();

  const created = {
    id: nextDemoId("66f10000"),
    referenceTag: `${prefix}-${tagNum}`,
    name: String(itemData.name || "").trim(),
    description: itemData.description ? String(itemData.description).trim() : null,
    category: itemData.category || "Other",
    status,
    location: String(itemData.location || "").trim(),
    zone: itemData.zone || null,
    imagePublicId: null,
    latitude: itemData.latitude ?? null,
    longitude: itemData.longitude ?? null,
    recoveryState: status === "found" ? "at_security" : null,
    custodyInfo: status === "found" ? "Held at Security Desk" : null,
    resolvedAt: null,
    createdAt: now,
    updatedAt: now,
    reporterId: activeUser.id,
  };

  demoItems = [created, ...demoItems];
  return { ...created };
}

export function updateDemoItem(id, updates = {}) {
  const idx = demoItems.findIndex((item) => item.id === id);
  if (idx === -1) {
    throw new ApiError("Item not found.", { status: 404, code: "NOT_FOUND" });
  }

  const activeUser = getActiveDemoUser();
  const isStaff = isDemoStaffRole(activeUser.role);
  const current = demoItems[idx];
  if (!isStaff && current.reporterId !== activeUser.id) {
    throw new ApiError("You can only update your own reports.", {
      status: 403,
      code: "INSUFFICIENT_ROLE",
    });
  }

  const next = {
    ...current,
    ...(updates.name !== undefined ? { name: updates.name } : {}),
    ...(updates.description !== undefined ? { description: updates.description || null } : {}),
    ...(updates.category !== undefined ? { category: updates.category } : {}),
    ...(updates.location !== undefined ? { location: updates.location } : {}),
    ...(updates.zone !== undefined ? { zone: updates.zone || null } : {}),
    ...(updates.latitude !== undefined ? { latitude: updates.latitude } : {}),
    ...(updates.longitude !== undefined ? { longitude: updates.longitude } : {}),
    ...(isStaff && updates.status !== undefined ? { status: updates.status } : {}),
    ...(isStaff && updates.recoveryState !== undefined ? { recoveryState: updates.recoveryState } : {}),
    ...(isStaff && updates.custodyInfo !== undefined ? { custodyInfo: updates.custodyInfo } : {}),
    updatedAt: new Date().toISOString(),
  };

  demoItems[idx] = next;
  syncDemoClaimItemSnapshots(id, {
    name: next.name,
    category: next.category,
    status: next.status,
    location: next.location,
    recoveryState: next.recoveryState,
  });

  if (!isStaff && next.reporterId !== activeUser.id) {
    const { reporterId: _omitted, ...withoutReporter } = next;
    void _omitted;
    return withoutReporter;
  }
  return { ...next };
}

export function getDemoClaims() {
  const activeUser = getActiveDemoUser();
  return demoClaims
    .filter((claim) => claim.claimantId === activeUser.id)
    .map(cloneDemoClaim);
}

export function getAllDemoClaims(query = {}) {
  requireDemoStaffUser();
  const statusFilter = query?.status ? String(query.status).toLowerCase().trim() : "";
  const itemIdFilter = query?.itemId ? String(query.itemId).trim() : "";

  return demoClaims
    .filter((claim) => {
      if (statusFilter && String(claim.status || "").toLowerCase() !== statusFilter) {
        return false;
      }
      if (itemIdFilter && String(claim.itemId || "") !== itemIdFilter) {
        return false;
      }
      return true;
    })
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    .map(cloneDemoClaim);
}

export function createDemoClaim({
  itemId,
  notes,
  distinguishingFeatures,
  knownContents,
  contextDetails,
}) {
  const activeUser = getActiveDemoUser();
  const item = demoItems.find((entry) => entry.id === itemId);
  if (!item) {
    throw new ApiError("Item not found.", { status: 404, code: "NOT_FOUND" });
  }
  if (item.status !== "found") {
    throw new ApiError("Claims can only be filed on found items.", { status: 400 });
  }
  if (item.reporterId === activeUser.id) {
    throw new ApiError("You cannot claim your own report.", { status: 403 });
  }

  const activeExists = demoClaims.some(
    (c) =>
      c.itemId === itemId &&
      c.claimantId === activeUser.id &&
      ["pending", "under_review", "approved"].includes(c.status),
  );
  if (activeExists) {
    throw new ApiError("You have already submitted a claim for this item.", { status: 409 });
  }

  const now = new Date().toISOString();
  const created = {
    id: nextDemoId("66f20000"),
    itemId,
    claimantId: activeUser.id,
    status: "pending",
    notes: JSON.stringify({
      notes: notes.trim(),
      distinguishingFeatures: distinguishingFeatures?.trim() || null,
      knownContents: knownContents?.trim() || null,
      contextDetails: contextDetails?.trim() || null,
    }),
    rejectionReason: null,
    reviewedBy: null,
    reviewedAt: null,
    createdAt: now,
    updatedAt: now,
    item: {
      id: item.id,
      name: item.name,
      category: item.category,
      status: item.status,
      location: item.location,
      imagePublicId: item.imagePublicId,
      recoveryState: item.recoveryState,
    },
    claimant: {
      id: activeUser.id,
      email: activeUser.email,
      fullName: activeUser.fullName,
      studentId: activeUser.studentId,
      department: activeUser.department,
      year: activeUser.year,
      phone: activeUser.phone,
      role: activeUser.role,
    },
    reviewedByUser: null,
  };

  demoClaims = [created, ...demoClaims];
  return cloneDemoClaim(created);
}

export function approveDemoClaim({ claimId }) {
  const reviewer = requireDemoStaffUser();
  const idx = demoClaims.findIndex((claim) => claim.id === claimId);
  if (idx === -1) {
    throw new ApiError("Claim not found.", { status: 404, code: "NOT_FOUND" });
  }

  const current = demoClaims[idx];
  if (current.status === "approved" || current.status === "rejected") {
    throw new ApiError(`This claim has already been ${current.status}.`, { status: 409 });
  }

  const now = new Date().toISOString();
  const itemIdx = demoItems.findIndex((item) => item.id === current.itemId);
  if (itemIdx !== -1) {
    demoItems[itemIdx] = {
      ...demoItems[itemIdx],
      recoveryState: "claim_approved",
      custodyInfo: "Ready for handover at Security Desk",
      updatedAt: now,
    };
  }
  syncDemoClaimItemSnapshots(current.itemId, { recoveryState: "claim_approved" });

  const updated = {
    ...demoClaims[idx],
    status: "approved",
    rejectionReason: null,
    reviewedBy: reviewer.id,
    reviewedAt: now,
    updatedAt: now,
    reviewedByUser: {
      id: reviewer.id,
      fullName: reviewer.fullName,
      email: reviewer.email,
      role: reviewer.role,
    },
  };
  demoClaims[idx] = updated;

  const itemName = demoItems[itemIdx]?.name || updated.item?.name || "Found Item";
  pushDemoNotification({
    userId: updated.claimantId,
    type: "claim_approved",
    title: "Ownership Claim Approved",
    message: `Your claim for ${itemName} has been approved. Visit the Security Desk (Rm 104) with your student ID for handover.`,
    relatedItemId: updated.itemId,
    relatedClaimId: updated.id,
  });

  return cloneDemoClaim(updated);
}

export function rejectDemoClaim({ claimId, rejectionReason = null }) {
  const reviewer = requireDemoStaffUser();
  const idx = demoClaims.findIndex((claim) => claim.id === claimId);
  if (idx === -1) {
    throw new ApiError("Claim not found.", { status: 404, code: "NOT_FOUND" });
  }

  const current = demoClaims[idx];
  if (current.status === "approved" || current.status === "rejected") {
    throw new ApiError(`This claim has already been ${current.status}.`, { status: 409 });
  }

  const now = new Date().toISOString();
  const hasOtherApproved = demoClaims.some(
    (c) => c.id !== claimId && c.itemId === current.itemId && c.status === "approved",
  );
  const nextRecoveryState = hasOtherApproved ? "claim_approved" : "at_security";

  const itemIdx = demoItems.findIndex((item) => item.id === current.itemId);
  if (itemIdx !== -1 && demoItems[itemIdx].recoveryState !== "handed_over") {
    demoItems[itemIdx] = {
      ...demoItems[itemIdx],
      recoveryState: nextRecoveryState,
      custodyInfo: hasOtherApproved
        ? "Ready for handover at Security Desk"
        : "Held at Security Desk",
      updatedAt: now,
    };
  }
  syncDemoClaimItemSnapshots(current.itemId, { recoveryState: nextRecoveryState });

  const feedback = rejectionReason ? String(rejectionReason).trim() : null;
  const updated = {
    ...demoClaims[idx],
    status: "rejected",
    rejectionReason: feedback || null,
    reviewedBy: reviewer.id,
    reviewedAt: now,
    updatedAt: now,
    reviewedByUser: {
      id: reviewer.id,
      fullName: reviewer.fullName,
      email: reviewer.email,
      role: reviewer.role,
    },
  };
  demoClaims[idx] = updated;

  const itemName = demoItems[itemIdx]?.name || updated.item?.name || "Found Item";
  pushDemoNotification({
    userId: updated.claimantId,
    type: "claim_rejected",
    title: "Claim Requires Additional Verification",
    message: feedback
      ? `Your claim for ${itemName} was not approved: ${feedback}`
      : `Your claim for ${itemName} was not approved. Review Security Desk feedback on the Claims page.`,
    relatedItemId: updated.itemId,
    relatedClaimId: updated.id,
  });

  return cloneDemoClaim(updated);
}

export function getDemoApprovedClaimForItem(itemId) {
  requireDemoStaffUser();
  if (!itemId) return null;
  const approved = demoClaims
    .filter((c) => c.itemId === itemId && c.status === "approved")
    .sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0));
  return approved[0] ? cloneDemoClaim(approved[0]) : null;
}

export function getDemoHandoverForItem(itemId) {
  requireDemoStaffUser();
  if (!itemId) return null;
  const record = demoHandovers.find((h) => h.itemId === itemId);
  return record ? cloneDemoHandover(record) : null;
}

export function completeDemoHandover({ itemId, claimId = null, receiverId, notes = null }) {
  const performer = requireDemoStaffUser();
  const itemIdx = demoItems.findIndex((item) => item.id === itemId);
  if (itemIdx === -1) {
    throw new ApiError("Item not found.", { status: 404, code: "NOT_FOUND" });
  }

  const item = demoItems[itemIdx];
  if (
    item.recoveryState === "handed_over" ||
    demoHandovers.some((handover) => handover.itemId === itemId)
  ) {
    throw new ApiError("This item has already been handed over.", { status: 409 });
  }
  if (item.status !== "found") {
    throw new ApiError("Item is not a found item awaiting handover.", { status: 400 });
  }

  const approvedClaim = claimId
    ? demoClaims.find((c) => c.id === claimId && c.itemId === itemId)
    : demoClaims
        .filter((c) => c.itemId === itemId && c.status === "approved")
        .sort((a, b) => new Date(b.updatedAt || b.createdAt || 0) - new Date(a.updatedAt || a.createdAt || 0))[0];

  if (!approvedClaim || approvedClaim.status !== "approved") {
    throw new ApiError("No approved claim exists for this item.", { status: 400 });
  }
  if (approvedClaim.claimantId !== receiverId) {
    throw new ApiError("Receiver does not match the approved claimant.", { status: 403 });
  }

  const now = new Date().toISOString();
  const handoverRecord = {
    id: nextDemoId("66f40000"),
    itemId,
    claimId: approvedClaim.id,
    receiverId,
    receiver: approvedClaim.claimant
      ? { id: approvedClaim.claimant.id, fullName: approvedClaim.claimant.fullName }
      : { id: receiverId, fullName: "Approved Claimant" },
    performedBy: performer.id,
    performer: {
      id: performer.id,
      fullName: performer.fullName,
    },
    notes: notes ? String(notes).trim() : "",
    handedOverAt: now,
    createdAt: now,
  };

  demoHandovers = [handoverRecord, ...demoHandovers];
  demoItems[itemIdx] = {
    ...item,
    status: "resolved",
    recoveryState: "handed_over",
    custodyInfo: "Returned to owner",
    resolvedAt: now,
    updatedAt: now,
  };
  syncDemoClaimItemSnapshots(itemId, {
    status: "resolved",
    recoveryState: "handed_over",
  });

  pushDemoNotification({
    userId: receiverId,
    type: "item_handed_over",
    title: "Item Handed Over",
    message: `${item.name} has been marked as handed over and resolved by ${performer.fullName}.`,
    relatedItemId: item.id,
    relatedClaimId: approvedClaim.id,
  });

  return cloneDemoHandover(handoverRecord);
}

export function getDemoNotifications() {
  const activeUser = getActiveDemoUser();
  return demoNotifications
    .filter((n) => (n.userId || DEMO_RAW_USER.id) === activeUser.id)
    .sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    .map((n) => ({ ...n }));
}

export function markDemoNotificationRead(notificationId) {
  const activeUser = getActiveDemoUser();
  const now = new Date().toISOString();
  let updated = null;
  demoNotifications = demoNotifications.map((n) => {
    if (n.id !== notificationId || (n.userId || DEMO_RAW_USER.id) !== activeUser.id) return n;
    updated = { ...n, readAt: n.readAt || now, isRead: true, updatedAt: now };
    return updated;
  });
  return updated ? { id: updated.id, readAt: updated.readAt, isRead: true } : null;
}

export function markAllDemoNotificationsRead() {
  const activeUser = getActiveDemoUser();
  const now = new Date().toISOString();
  let modifiedCount = 0;
  demoNotifications = demoNotifications.map((n) => {
    if ((n.userId || DEMO_RAW_USER.id) !== activeUser.id || n.isRead) return n;
    modifiedCount += 1;
    return { ...n, readAt: now, isRead: true, updatedAt: now };
  });
  return { modifiedCount, message: "All notifications marked as read." };
}
