import "next-auth";
import { type AppAgeGroup, type AppRole } from "@/lib/auth-schema";

declare module "next-auth" {
  interface User {
    id?: string;
    ageGroup?: AppAgeGroup;
    role?: AppRole;
    city?: string;
    guardianEmail?: string | null;
  }

  interface Session {
    user: {
      id: string;
      name?: string | null;
      email?: string | null;
      image?: string | null;
      ageGroup?: AppAgeGroup;
      role?: AppRole;
      city?: string;
      guardianEmail?: string | null;
    };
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
