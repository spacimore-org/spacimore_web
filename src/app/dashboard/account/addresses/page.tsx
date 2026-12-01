import { MapPin } from "lucide-react";

export default function AddressesPage() {
  return (
    <div>
      <header className="account-page-heading">
        <div>
          <span className="account-page-eyebrow">DELIVERY PREFERENCES</span>
          <h1>Address Book</h1>
          <p>Manage the places where you receive your orders.</p>
        </div>
      </header>
      <section className="account-panel">
        <div className="account-empty-state">
          <span className="overview-empty-icon"><MapPin aria-hidden="true" size={24} /></span>
          <h3>Saved addresses aren’t available yet</h3>
          <p>Address-book management is not set up for customer accounts yet.</p>
        </div>
      </section>
    </div>
  );
}
