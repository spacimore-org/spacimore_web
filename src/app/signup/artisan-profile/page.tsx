import { redirect } from "next/navigation";
import { isAuthSessionMissingError } from "@supabase/supabase-js";
import { ArtisanProfileForm } from "@/components/artisan-profile";
import { UsernameForm } from "@/components/username-form";
import { createClient } from "@/lib/supabase/server";

export const instant = false;

export default async function ArtisanProfilePage() {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getUser();
  if (error && !isAuthSessionMissingError(error)) throw error;
  if (!data.user) redirect("/login");
  if (data.user.user_metadata.account_role !== "provide_service") redirect("/dashboard");
  if (data.user.user_metadata.account_verified !== true) redirect("/verify-account");

  const { data: profile, error: profileError } = await supabase
    .from("user_profiles")
    .select("username")
    .eq("user_id", data.user.id)
    .maybeSingle();
  if (profileError) throw profileError;
  if (!profile) throw new Error("Your profile could not be loaded.");

  return (
    <>
      <section className="artisan-profile-username">
        <h2>Username</h2>
        <UsernameForm username={profile.username} />
      </section>
      <ArtisanProfileForm />
    </>
  );
}
