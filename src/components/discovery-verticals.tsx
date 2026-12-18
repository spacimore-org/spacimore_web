"use client";

import Link from "next/link";
import { BadgeCheck, Clock3, MapPin, Star, Utensils } from "lucide-react";
import { useState } from "react";

const serviceCategories = ["All", "Plumbing", "Electrical", "Cleaning", "Beauty", "Tailoring"];

const services = [
  { id: "osaro-plumbing", name: "Osaro Plumbing Works", category: "Plumbing", location: "GRA, Benin City", rating: "4.9", jobs: "186", price: 12000, image: "https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=700&q=80" },
  { id: "ada-home-cleaning", name: "Ada Sparkle Cleaning", category: "Cleaning", location: "Lekki, Lagos", rating: "4.8", jobs: "142", price: 8000, image: "https://images.unsplash.com/photo-1527515637462-cff94eecc1ac?auto=format&fit=crop&w=700&q=80" },
  { id: "bright-electrical", name: "Bright Electrical Services", category: "Electrical", location: "Wuse, Abuja", rating: "4.9", jobs: "98", price: 15000, image: "https://images.unsplash.com/photo-1621905252507-b35492cc74b4?auto=format&fit=crop&w=700&q=80" },
  { id: "lina-beauty-studio", name: "Lina Beauty Studio", category: "Beauty", location: "GRA, Port Harcourt", rating: "4.7", jobs: "211", price: 6000, image: "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=700&q=80" },
];

const restaurantCategories = ["All", "Fast Food", "African", "Grills", "Swallows", "Pastries"];

const restaurants = [
  { id: "buka24", name: "Buka 24", category: "African", location: "Sapele Road, Benin City", rating: "4.8", time: "25-35 min", fee: "₦800", image: "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=700&q=80" },
  { id: "grill-house", name: "The Grill House", category: "Grills", location: "Lekki, Lagos", rating: "4.7", time: "30-40 min", fee: "₦1,000", image: "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=700&q=80" },
  { id: "golden-fork", name: "Golden Fork", category: "Fast Food", location: "Wuse, Abuja", rating: "4.6", time: "20-30 min", fee: "₦600", image: "https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=700&q=80" },
  { id: "sweetcrumb", name: "Sweetcrumb Bakery", category: "Pastries", location: "Bodija, Ibadan", rating: "4.9", time: "15-25 min", fee: "Free", image: "https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=700&q=80" },
];

export function DiscoveryVerticals() {
  const [serviceCategory, setServiceCategory] = useState("All");
  const [restaurantCategory, setRestaurantCategory] = useState("All");

  const visibleServices = serviceCategory === "All"
    ? services
    : services.filter((service) => service.category === serviceCategory);
  const visibleRestaurants = restaurantCategory === "All"
    ? restaurants
    : restaurants.filter((restaurant) => restaurant.category === restaurantCategory);

  return (
    <>
      <section className="discovery-section" id="services" aria-labelledby="services-title">
        <div className="discovery-heading">
          <div>
            <span>VERIFIED PROFESSIONALS</span>
            <h2 id="services-title">Top Rated &amp; Verified Artisans Near You</h2>
          </div>
          <Link href="/services">See all services</Link>
        </div>
        <div className="discovery-filters" aria-label="Filter services by category">
          {serviceCategories.map((category) => (
            <button
              aria-pressed={serviceCategory === category}
              className={serviceCategory === category ? "is-selected" : ""}
              key={category}
              onClick={() => setServiceCategory(category)}
              type="button"
            >
              {category}
            </button>
          ))}
        </div>
        <div className="discovery-card-grid">
          {visibleServices.map((service) => (
            <article className="discovery-service-card" key={service.id}>
              <div className="discovery-card-image" style={{ backgroundImage: `url(${service.image})` }}>
                <span className="discovery-verified"><BadgeCheck size={12} /> Verified</span>
              </div>
              <div className="discovery-service-copy">
                <small>{service.category}</small>
                <h3>{service.name}</h3>
                <p><MapPin size={12} /> {service.location}</p>
                <div className="discovery-service-meta">
                  <span><Star size={13} fill="currentColor" /> {service.rating} ({service.jobs})</span>
                  <strong>From ₦{service.price.toLocaleString("en-NG")}</strong>
                </div>
                <Link href={`/services/${service.id}`}>View &amp; Book</Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="discovery-section discovery-food-section" id="food" aria-labelledby="food-title">
        <div className="discovery-heading">
          <div>
            <span>DELIVERING ACROSS NIGERIA</span>
            <h2 id="food-title">Popular Restaurants Near You</h2>
          </div>
          <Link href="/food">Explore food</Link>
        </div>
        <div className="discovery-filters" aria-label="Filter restaurants by cuisine">
          {restaurantCategories.map((category) => (
            <button
              aria-pressed={restaurantCategory === category}
              className={restaurantCategory === category ? "is-selected" : ""}
              key={category}
              onClick={() => setRestaurantCategory(category)}
              type="button"
            >
              {category}
            </button>
          ))}
        </div>
        <div className="discovery-card-grid">
          {visibleRestaurants.map((restaurant) => (
            <article className="discovery-food-card" key={restaurant.id}>
              <div className="discovery-card-image" style={{ backgroundImage: `url(${restaurant.image})` }}>
                <span className="discovery-open"><Utensils size={11} /> Open</span>
              </div>
              <div className="discovery-food-copy">
                <small>{restaurant.category}</small>
                <h3>{restaurant.name}</h3>
                <p><MapPin size={12} /> {restaurant.location}</p>
                <div className="discovery-food-meta">
                  <span><Star size={13} fill="currentColor" /> {restaurant.rating}</span>
                  <span><Clock3 size={13} /> {restaurant.time}</span>
                  <strong>{restaurant.fee}</strong>
                </div>
                <Link href={`/food/restaurants/${restaurant.id}`}>View menu</Link>
              </div>
            </article>
          ))}
        </div>
      </section>
    </>
  );
}
