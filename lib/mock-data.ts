export type ExperienceMode = "kids" | "young-adult" | "guardian";
export type DashboardTab = "overview" | "discover" | "kids" | "sessions" | "security";
export type ConnectionStatus = "live" | "focus" | "offline";

export interface ThemeSwatch {
  id: string;
  name: string;
  accent: string;
  surface: string;
  glow: string;
}

export interface ExperienceCard {
  id: ExperienceMode;
  label: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  summary: string;
  mood: string;
}

export interface SpotlightCard {
  id: string;
  title: string;
  description: string;
  category: string;
  time: string;
  host: string;
  audience: ExperienceMode | "everyone";
  tags: string[];
}

export interface MomentCard {
  id: string;
  title: string;
  author: string;
  summary: string;
  category: string;
  audience: ExperienceMode | "everyone";
  status: string;
}

export interface KidQuest {
  id: string;
  title: string;
  description: string;
  points: number;
  skill: string;
  requiresApproval: boolean;
}

export interface ApprovalCard {
  id: string;
  title: string;
  description: string;
  owner: string;
  window: string;
}

export interface SessionCard {
  id: string;
  title: string;
  format: string;
  time: string;
  access: string;
  audience: ExperienceMode | "everyone";
  description: string;
  live: boolean;
}

export interface FamilyCircle {
  id: string;
  name: string;
  role: string;
  topic: string;
  location: string;
  status: ConnectionStatus;
}

export interface SecurityCard {
  id: string;
  title: string;
  description: string;
  tone: "healthy" | "attention";
}

export const dashboardTabs: Array<{ id: DashboardTab; label: string; mobile: string }> = [
  { id: "overview", label: "Overview", mobile: "Home" },
  { id: "discover", label: "Discover", mobile: "Discover" },
  { id: "kids", label: "Kids Lab", mobile: "Kids" },
  { id: "sessions", label: "Sessions", mobile: "Rooms" },
  { id: "security", label: "Security", mobile: "Security" },
];

export const themeSwatches: ThemeSwatch[] = [
  {
    id: "sunburst",
    name: "Sunburst",
    accent: "#f97316",
    surface: "linear-gradient(135deg, rgba(255, 242, 227, 0.96), rgba(255, 214, 179, 0.92))",
    glow: "rgba(249, 115, 22, 0.22)",
  },
  {
    id: "lagoon",
    name: "Lagoon",
    accent: "#0f766e",
    surface: "linear-gradient(135deg, rgba(228, 252, 249, 0.96), rgba(170, 237, 224, 0.92))",
    glow: "rgba(15, 118, 110, 0.2)",
  },
  {
    id: "nova",
    name: "Nova",
    accent: "#2563eb",
    surface: "linear-gradient(135deg, rgba(235, 244, 255, 0.96), rgba(196, 221, 255, 0.94))",
    glow: "rgba(37, 99, 235, 0.22)",
  },
  {
    id: "petal",
    name: "Petal",
    accent: "#db2777",
    surface: "linear-gradient(135deg, rgba(255, 239, 248, 0.96), rgba(253, 209, 229, 0.94))",
    glow: "rgba(219, 39, 119, 0.22)",
  },
];

export const experienceCards: ExperienceCard[] = [
  {
    id: "kids",
    label: "Kids",
    shortLabel: "Kids",
    title: "Playful learning with guardrails",
    subtitle: "Big animations, easy flows, extra safety checkpoints.",
    summary: "Story quests, guardian approvals, safe clubs, reading streaks, and low-friction controls.",
    mood: "Colorful motion with confidence-building prompts",
  },
  {
    id: "young-adult",
    label: "Young Adult",
    shortLabel: "Young",
    title: "Momentum for study, social circles, and discovery",
    subtitle: "Focused layouts for clubs, events, and collaboration.",
    summary: "Creator rooms, exam groups, event plans, and real-time friends-in-focus indicators.",
    mood: "Fast, ambitious, and goal-driven",
  },
  {
    id: "guardian",
    label: "Parents & Guardians",
    shortLabel: "Guardians",
    title: "Oversight without friction",
    subtitle: "Keep sessions healthy while staying close to the family feed.",
    summary: "Approvals, safety settings, auth health, and shared family scheduling from one control center.",
    mood: "Calm visibility and security-first actions",
  },
];

export const spotlightCards: SpotlightCard[] = [
  {
    id: "creative-lab",
    title: "Creative Lab Sprint",
    description: "Young adults can co-build study decks, swap notes, and publish event kits in one shared room.",
    category: "Collaboration",
    time: "Today, 7:30 PM",
    host: "Aarav Nova",
    audience: "young-adult",
    tags: ["Notes Sync", "Focus Timer", "Peer Review"],
  },
  {
    id: "guardian-watch",
    title: "Guardian Watch Desk",
    description: "See approvals, session access, and account safety in one live panel without interrupting the kids experience.",
    category: "Safety",
    time: "Always on",
    host: "Riya Sharma",
    audience: "guardian",
    tags: ["Approvals", "Session Health", "Protected Rooms"],
  },
  {
    id: "kids-club",
    title: "Adventure Club",
    description: "Kids unlock badges by completing story quests, reading milestones, and kindness missions with guardian visibility.",
    category: "Kids Growth",
    time: "Live now",
    host: "Mia Spark",
    audience: "kids",
    tags: ["Badges", "Story Mode", "Guardian OK"],
  },
  {
    id: "family-stream",
    title: "Family Stream Room",
    description: "A cross-age watch room with synchronized playback, emoji-free reactions, moderated chat, and device-aware access.",
    category: "Together",
    time: "Tonight, 8:00 PM",
    host: "party-time",
    audience: "everyone",
    tags: ["Watch Together", "Safe Chat", "Family Queue"],
  },
];

export const momentCards: MomentCard[] = [
  {
    id: "moment-1",
    title: "Study circle hit a 92-minute focus streak",
    author: "Exam Crew",
    summary: "Everyone stayed locked in, notes were synced, and the recap is ready for late joiners.",
    category: "Focus",
    audience: "young-adult",
    status: "Trending",
  },
  {
    id: "moment-2",
    title: "Kids reading quest unlocked a new badge",
    author: "Adventure Club",
    summary: "The next story mission is open and parents can review progress from the same dashboard.",
    category: "Kids",
    audience: "kids",
    status: "Fresh",
  },
  {
    id: "moment-3",
    title: "Two-step room approval turned on for private audio spaces",
    author: "Security Center",
    summary: "Sessions now show access level, auth status, and guardian visibility before anyone joins.",
    category: "Security",
    audience: "everyone",
    status: "Protected",
  },
];

export const kidQuests: KidQuest[] = [
  {
    id: "quest-reading",
    title: "Reading Rocket",
    description: "Finish 15 minutes of guided reading and record one new word you learned.",
    points: 80,
    skill: "Reading",
    requiresApproval: true,
  },
  {
    id: "quest-math",
    title: "Math Galaxy",
    description: "Solve five level-based challenges and unlock a bright star trail animation.",
    points: 120,
    skill: "Math",
    requiresApproval: false,
  },
  {
    id: "quest-kindness",
    title: "Kindness Mission",
    description: "Send a positive note to a family member and collect a heart badge.",
    points: 60,
    skill: "Confidence",
    requiresApproval: false,
  },
];

export const approvalCards: ApprovalCard[] = [
  {
    id: "approval-room",
    title: "Private science room access",
    description: "Mia wants to join a moderated experiment club with voice and whiteboard enabled.",
    owner: "Mia Spark",
    window: "Opens at 6:15 PM",
  },
  {
    id: "approval-upload",
    title: "Profile avatar refresh",
    description: "A new illustrated avatar is waiting for guardian confirmation before it goes live.",
    owner: "Kids Space",
    window: "Pending review",
  },
];

export const sessionCards: SessionCard[] = [
  {
    id: "session-focus",
    title: "Night Focus Room",
    format: "Audio + timer",
    time: "Starts in 18 mins",
    access: "Signed-in members",
    audience: "young-adult",
    description: "Quiet music, guided sprints, and auto-saved study summaries.",
    live: false,
  },
  {
    id: "session-story",
    title: "Story Castle",
    format: "Voice + reactions",
    time: "Live now",
    access: "Guardian-approved",
    audience: "kids",
    description: "Animated storytelling with one-tap raise-hand and moderated reactions only.",
    live: true,
  },
  {
    id: "session-family",
    title: "Family Lounge",
    format: "Video + shared agenda",
    time: "Tonight, 8:00 PM",
    access: "Trusted family circle",
    audience: "everyone",
    description: "A shared room for updates, photos, and event planning with secure session cookies.",
    live: false,
  },
];

export const familyCircles: FamilyCircle[] = [
  {
    id: "circle-1",
    name: "Riya Sharma",
    role: "Guardian",
    topic: "Approving kids sessions",
    location: "Delhi",
    status: "live",
  },
  {
    id: "circle-2",
    name: "Aarav Nova",
    role: "Study Captain",
    topic: "Sharing exam recap cards",
    location: "Bengaluru",
    status: "focus",
  },
  {
    id: "circle-3",
    name: "Mia Spark",
    role: "Adventure Club",
    topic: "Reading quest complete",
    location: "Kolkata",
    status: "live",
  },
  {
    id: "circle-4",
    name: "Family Media Room",
    role: "Shared Space",
    topic: "Queue ready for tonight",
    location: "Private family room",
    status: "offline",
  },
];

export const securityCards: SecurityCard[] = [
  {
    id: "security-auth",
    title: "Auth.js credentials",
    description: "Official credential provider with hashed passwords and protected sign-in routes.",
    tone: "healthy",
  },
  {
    id: "security-session",
    title: "JWT-backed session",
    description: "The app keeps a signed session token in cookies so reloads stay secure and consistent.",
    tone: "healthy",
  },
  {
    id: "security-guardian",
    title: "Kids approval gates",
    description: "Selected rooms and profile changes can be blocked until a guardian approves them.",
    tone: "healthy",
  },
  {
    id: "security-secret",
    title: "Production secret still needed",
    description: "Set AUTH_SECRET in the environment before deploying outside local development.",
    tone: "attention",
  },
];

export const authHighlights = [
  "Protected routes and auth redirects",
  "Hashed credentials with bcrypt",
  "JWT session cookies via Auth.js",
  "Kid account guardian linking",
];
