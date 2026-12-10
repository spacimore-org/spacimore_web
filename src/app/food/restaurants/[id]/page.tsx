import "../../../marketplace.css";
import Link from "next/link";

export const instant = false;

export default async function RestaurantDetails({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  return (
    <main className="detail-placeholder market-container">
      <span>RESTAURANT MENU</span>
      <h1>Restaurant menu</h1>
      <p>Online ordering is coming next. Your selected restaurant is: <strong>{id}</strong></p>
      <Link href="/food">Back to Food</Link>
    </main>
  );
}
