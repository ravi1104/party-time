import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { type AppAgeGroup, type AppRole, signInSchema } from "@/lib/auth-schema";
import { verifyUserCredentials } from "@/lib/auth-store";

function stripProtocol(value: string) {
  return value.replace(/^https?:\/\//i, "");
}

function resolveAuthUrl() {
  const configuredUrl = process.env.AUTH_URL ?? process.env.NEXTAUTH_URL;
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL ?? process.env.VERCEL_URL;
  const vercelUrl = vercelHost ? `https://${stripProtocol(vercelHost)}` : undefined;

  if (!configuredUrl) {
    return vercelUrl;
  }

  if (process.env.VERCEL === "1" && /localhost|127\.0\.0\.1/i.test(configuredUrl)) {
    return vercelUrl ?? configuredUrl;
  }

  return configuredUrl;
}

const resolvedAuthUrl = resolveAuthUrl();

if (resolvedAuthUrl) {
  process.env.AUTH_URL = resolvedAuthUrl;
}

if (!process.env.AUTH_SECRET && process.env.NEXTAUTH_SECRET) {
  process.env.AUTH_SECRET = process.env.NEXTAUTH_SECRET;
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  secret: process.env.AUTH_SECRET ?? "partytime-local-auth-secret-change-me",
  session: {
    strategy: "jwt",
    maxAge: 60 * 60 * 24 * 7,
  },
  pages: {
    signIn: "/",
  },
  providers: [
    Credentials({
      name: "Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        try {
          const parsed = signInSchema.safeParse({
            email: credentials?.email,
            password: credentials?.password,
          });

          if (!parsed.success) {
            console.warn("[auth] Validation failed:", parsed.error.issues[0]?.message);
            return null;
          }

          const user = await verifyUserCredentials(parsed.data.email, parsed.data.password);

          if (!user) {
            console.warn("[auth] User verification failed for email:", parsed.data.email);
            return null;
          }

          console.log("[auth] Login successful for user:", user.id, user.email);
          return {
            id: user.id,
            name: user.name,
            email: user.email,
            ageGroup: user.ageGroup,
            role: user.role,
            city: user.city,
            guardianEmail: user.guardianEmail,
          };
        } catch (error) {
          console.error("[auth] authorize error:", error);
          return null;
        }
      },
    }),
  ],
  callbacks: {
    redirect({ url, baseUrl }) {
      if (url.startsWith("/")) {
        return `${baseUrl}${url}`;
      }

      try {
        const nextUrl = new URL(url);
        return nextUrl.origin === baseUrl ? url : baseUrl;
      } catch {
        return baseUrl;
      }
    },
    jwt({ token, user }) {
      if (user) {
        token.ageGroup = user.ageGroup;
        token.role = user.role;
        token.city = user.city;
        token.guardianEmail = user.guardianEmail;
      }

      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = token.sub ?? "";
        session.user.ageGroup = token.ageGroup as AppAgeGroup | undefined;
        session.user.role = token.role as AppRole | undefined;
        session.user.city = token.city as string | undefined;
        session.user.guardianEmail = token.guardianEmail as string | null | undefined;
      }

      return session;
    },
  },
});
