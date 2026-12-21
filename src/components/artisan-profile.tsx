"use client";

import { Camera, ChevronDown, ChevronLeft, MapPin, Wrench } from "lucide-react";
import Image from "next/image";
import { useActionState } from "react";
import { updateArtisanProfileAction, type AuthActionState } from "@/app/actions";
import "./vendor-welcome.css";

const initialState: AuthActionState = {};

export function ArtisanProfileForm() {
  const [state, action, pending] = useActionState(updateArtisanProfileAction, initialState);

  return (
    <main className="artisan-profile-page">
      <section className="artisan-profile-shell" aria-labelledby="artisan-profile-title">
        <header className="artisan-profile-header">
          <button
            aria-label="Go back"
            className="artisan-profile-back"
            onClick={() => window.history.back()}
            type="button"
          >
            <ChevronLeft aria-hidden="true" size={22} />
          </button>
          <Image
            alt="MarketPlace"
            className="artisan-profile-logo"
            height={110}
            priority
            src="/header.png"
            width={344}
          />
          <span aria-hidden="true" />
        </header>

        <div className="artisan-profile-progress" aria-label="Profile setup progress">
          <span className="is-complete">1 Account</span>
          <span className="is-current">2 Profile</span>
          <span>3 First Service</span>
        </div>

        <div className="artisan-profile-intro">
          <div className="artisan-profile-photo">
            <Camera aria-hidden="true" size={28} />
            <span>Add photo</span>
          </div>
          <div>
            <h1 id="artisan-profile-title">Build your <span>professional profile</span></h1>
            <p>Customers are more likely to book an Artisan with clear skills and experience.</p>
          </div>
        </div>

        <form action={action} className="artisan-profile-form">
          <div className="artisan-profile-grid">
            <div className="artisan-profile-field">
              <label htmlFor="artisan-category">Primary Category *</label>
              <div className="artisan-profile-control">
                <Wrench aria-hidden="true" size={19} />
                <select id="artisan-category" name="category" required defaultValue="">
                  <option disabled value="">Choose a category</option>
                  <option value="Plumbing">Plumbing</option>
                  <option value="Electrical">Electrical</option>
                  <option value="Cleaning">Cleaning</option>
                  <option value="Beauty">Beauty</option>
                  <option value="Tailoring">Tailoring</option>
                  <option value="Carpentry">Carpentry</option>
                  <option value="Construction">Construction</option>
                </select>
                <ChevronDown aria-hidden="true" size={18} />
              </div>
            </div>
            <div className="artisan-profile-field">
              <label htmlFor="artisan-location">Service Area *</label>
              <div className="artisan-profile-control">
                <MapPin aria-hidden="true" size={19} />
                <input id="artisan-location" name="location" placeholder="City or area" required />
              </div>
            </div>
          </div>

          <div className="artisan-profile-grid">
            <div className="artisan-profile-field">
              <label htmlFor="artisan-experience">Experience *</label>
              <div className="artisan-profile-control">
                <select id="artisan-experience" name="experience" required defaultValue="">
                  <option disabled value="">Choose experience</option>
                  <option value="Less than 1 year">Less than 1 year</option>
                  <option value="1-3 years">1-3 years</option>
                  <option value="3-5 years">3-5 years</option>
                  <option value="5+ years">5+ years</option>
                </select>
                <ChevronDown aria-hidden="true" size={18} />
              </div>
            </div>
            <div className="artisan-profile-field">
              <label htmlFor="artisan-work-type">Work Preference *</label>
              <div className="artisan-profile-control">
                <select id="artisan-work-type" name="workType" required defaultValue="">
                  <option disabled value="">Choose work type</option>
                  <option value="On-site">On-site jobs</option>
                  <option value="Remote">Remote jobs</option>
                  <option value="On-site and remote">On-site and remote</option>
                </select>
                <ChevronDown aria-hidden="true" size={18} />
              </div>
            </div>
          </div>

          <div className="artisan-profile-field">
            <label htmlFor="artisan-skills">Skills *</label>
            <div className="artisan-profile-control">
              <input id="artisan-skills" name="skills" placeholder="Example: Tiling, Plumbing installation" required />
            </div>
          </div>

          <div className="artisan-profile-field">
            <label htmlFor="artisan-bio">Professional Bio</label>
            <div className="artisan-profile-control artisan-profile-textarea">
              <textarea
                id="artisan-bio"
                maxLength={500}
                name="bio"
                placeholder="Describe your experience and the quality of work you provide"
              />
            </div>
          </div>

          {state.error && (
            <p className="form-message form-message-error" role="alert">{state.error}</p>
          )}
          <button className="artisan-profile-submit" disabled={pending} type="submit">
            {pending ? "Saving profile..." : "Save & Continue"}
          </button>
        </form>
      </section>
    </main>
  );
}
