import { MessageCircle } from "lucide-react";

export default function MessagesPage() {
  return (
    <div>
      <header className="account-page-heading">
        <div>
          <span className="account-page-eyebrow">CUSTOMER SUPPORT</span>
          <h1>Inbox</h1>
          <p>Keep your SpaciMore messages in one place.</p>
        </div>
      </header>
      <section className="account-panel">
        <div className="account-empty-state">
          <span className="overview-empty-icon"><MessageCircle aria-hidden="true" size={24} /></span>
          <h3>Your inbox is empty</h3>
          <p>Messages from SpaciMore will appear here when inbox messaging is enabled.</p>
        </div>
      </section>
    </div>
  );
}
