import { z } from "zod";

export const displayNameSchema = z
  .string()
  .min(1, "Display name must be at least 1 character")
  .max(100, "Display name must be 100 characters or fewer")
  .regex(
    /^[a-zA-Z0-9._]+$/,
    "Display name may only contain letters, numbers, underscores, and periods"
  )
  .refine(
    (val) => !/[!@#$%^&*()\-+=\[\]{};':"\\|,<>/?`~ ]/.test(val),
    { message: "Display name contains an invalid character." }
  );

export const usernameSchema = z
  .string()
  .min(3, "Username must be at least 3 characters")
  .max(30, "Username must be 30 characters or fewer")
  .regex(
    /^[a-zA-Z0-9._]+$/,
    "Username may only contain letters, numbers, underscores, and periods"
  )
  .refine(
    (val) => !/[!@#$%^&*()\-+=\[\]{};':"\\|,<>/?`~ ]/.test(val),
    { message: "Username contains an invalid character." }
  );

/** Lowercase, because that's how login looks addresses up. */
const emailSchema = z.string().trim().toLowerCase().email();

export const registerSchema = z.object({
  email: emailSchema,
  username: usernameSchema,
  password: z.string().min(8),
  displayName: displayNameSchema.optional(),
  /** Username from an invite link (/join/<username>); the two accounts follow each other. */
  invitedBy: z.string().min(1).max(30).optional(),
  /** Ticked "I agree to the Terms of Service and Privacy Policy". Sign-up is refused without it. */
  acceptTerms: z.literal(true, { errorMap: () => ({ message: "You need to agree to the Terms of Service and Privacy Policy." }) }),
  /** Token from the Cloudflare Turnstile widget ("Verify you are human"). */
  turnstileToken: z.string().min(1, "Confirm you’re not a robot.").max(2048),
});

export const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export const getUserProfileSchema = z.object({
  username: z.string().min(1),
});

export const followUserSchema = z.object({
  userId: z.string().min(1),
});

export const getPaginatedSchema = z.object({
  userId: z.string().min(1),
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(50).default(20),
});

/** True for photos uploaded through Groovelog, which are the only ones a profile can use. */
export function isUploadedAvatar(url: string): boolean {
  try {
    const { protocol, hostname, pathname } = new URL(url);
    return protocol === "https:" && hostname.endsWith(".public.blob.vercel-storage.com") && pathname.startsWith("/avatars/");
  } catch {
    return false;
  }
}

export const requestPasswordResetSchema = z.object({ email: emailSchema });

export const PASSWORD_MIN = 8;

export const resetPasswordSchema = z.object({
  token: z.string().min(1).max(200),
  password: z.string().min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters`).max(200),
});

export const confirmEmailSchema = z.object({ token: z.string().min(1).max(200) });

export const changeEmailSchema = z.object({ email: emailSchema, password: z.string().min(1).max(200) });

export const deleteAccountSchema = z.object({ password: z.string().min(1).max(200) });

export const updateProfileSchema = z.object({
  displayName: displayNameSchema.optional(),
  bio: z.string().max(500).optional(),
  /** Null removes the photo. */
  avatarUrl: z.string().refine(isUploadedAvatar, "Upload the photo here first.").nullable().optional(),
});

export const getRecentActivitySchema = z.object({
  userId: z.string().min(1),
  cursor: z.string().optional(),
  limit: z.number().int().min(1).max(50).default(20),
});

export const searchUsersSchema = z.object({
  query: z.string().min(1),
  cursor: z.number().int().min(0).optional(),
});

export const changeUsernameSchema = z.object({
  username: usernameSchema,
});
