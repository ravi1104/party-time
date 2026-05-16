import { type DefaultSession } from "next-auth";
import { type AppAgeGroup, type AppRole } from "@/lib/auth-schema";

declare module "next-auth" {
  interface Session {
    user: DefaultSession["user"] & {
      id: string;
      ageGroup?: AppAgeGroup;
      role?: AppRole;
      city?: string;
      guardianEmail?: string | null;
    };
  }

  interface User {
    ageGroup?: AppAgeGroup;
    role?: AppRole;
    city?: string;
    guardianEmail?: string | null;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    ageGroup?: AppAgeGroup;
    role?: AppRole;
    city?: string;
    guardianEmail?: string | null;
  }
}
