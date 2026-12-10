import "../../marketplace.css";
import Link from "next/link";

export const instant = false;

export default async function ServiceDetails({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return (
    <main className="detail-placeholder market-container">
      <span>SERVICE PROFESSIONAL</span>
      <h1>Professional profile</h1>
      <p>Profile booking is coming next. Your selected service is: <strong>{id}</strong></p>
      <Link href="/services">Back to Services</Link>
    </main>
  );
}
