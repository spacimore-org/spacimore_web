import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  BadgeCheck,
  Boxes,
  BriefcaseBusiness,
  ChefHat,
  CircleDollarSign,
  CookingPot,
  HardHat,
  House,
  Link2,
  PackageCheck,
  ShoppingBag,
  Sparkles,
  Store,
  Utensils,
  Warehouse,
} from "lucide-react";

export type HubHeroSlide = {
  kicker: string;
  title: ReactNode;
  description: string;
  primary?: string;
  primaryHref: string;
  secondary?: string;
  secondaryHref?: string;
  image: string;
  alt: string;
  KickerIcon: LucideIcon;
};

export const marketplaceHeroSlides: HubHeroSlide[] = [
  {
    kicker: "SHOP PRODUCTS YOU'LL LOVE",
    title: <>Find your next<br /><span>everyday favorite.</span></>,
    description: "Explore fashion, electronics, home essentials and more from sellers across Nigeria.",
    primary: "Shop Products",
    primaryHref: "#products",
    secondary: "Browse Categories",
    secondaryHref: "#categories",
    image: "/hero-shopping.webp",
    alt: "Shoppers browsing products in a local marketplace",
    KickerIcon: ShoppingBag,
  },
  {
    kicker: "FRESH FINDS FOR EVERY DAY",
    title: <>Good picks.<br /><span>Great everyday value.</span></>,
    description: "Discover useful products for your home, wardrobe and daily routine in one place.",
    primary: "Explore Top Picks",
    primaryHref: "#popular",
    secondary: "Shop All Products",
    secondaryHref: "#products",
    image: "https://images.unsplash.com/photo-1490481651871-ab68de25d43d?auto=format&fit=crop&w=1600&q=85",
    alt: "A curated display of clothing and everyday shopping finds",
    KickerIcon: Sparkles,
  },
  {
    kicker: "ELECTRONICS AND ACCESSORIES",
    title: <>Upgrade your<br /><span>everyday essentials.</span></>,
    description: "Shop phones, audio, accessories and home products from the SpaciMore marketplace.",
    primary: "Browse Products",
    primaryHref: "#products",
    secondary: "Explore Categories",
    secondaryHref: "#categories",
    image: "https://images.unsplash.com/photo-1498049794561-7780e7231661?auto=format&fit=crop&w=1600&q=85",
    alt: "Consumer electronics and accessories displayed for shopping",
    KickerIcon: PackageCheck,
  },
];

export const artisanHeroSlides: HubHeroSlide[] = [
  {
    kicker: "LOCAL SKILLS. TRUSTED PROFESSIONALS.",
    title: <>Find the right pro<br /><span>for every job.</span></>,
    description: "Connect with local artisans for repairs, installations, cleaning and other everyday projects.",
    primary: "Find an Artisan",
    primaryHref: "#service-list-title",
    secondary: "Explore Services",
    secondaryHref: "#service-list-title",
    image: "https://images.unsplash.com/photo-1581578731548-c64695cc6952?auto=format&fit=crop&w=1600&q=85",
    alt: "A professional cleaning artisan at work",
    KickerIcon: HardHat,
  },
  {
    kicker: "HOME REPAIRS AND INSTALLATIONS",
    title: <>Reliable help<br /><span>starts close to home.</span></>,
    description: "Find experienced local professionals for plumbing, electrical work and home improvements.",
    primary: "Browse Professionals",
    primaryHref: "#service-list-title",
    secondary: "See Service Categories",
    secondaryHref: "#service-list-title",
    image: "https://images.unsplash.com/photo-1621905252507-b35492cc74b4?auto=format&fit=crop&w=1600&q=85",
    alt: "An electrician working on a home installation",
    KickerIcon: BadgeCheck,
  },
  {
    kicker: "BOOK LOCAL EXPERTS",
    title: <>Skilled hands.<br /><span>Work done with care.</span></>,
    description: "Discover nearby specialists for tailoring, carpentry, beauty and more.",
    primary: "Discover Artisans",
    primaryHref: "#service-list-title",
    secondary: "View Popular Services",
    secondaryHref: "#service-list-title",
    image: "https://images.unsplash.com/photo-1504148455328-c376907d081c?auto=format&fit=crop&w=1600&q=85",
    alt: "A carpenter carefully building a furniture piece",
    KickerIcon: BriefcaseBusiness,
  },
];

export const foodHeroSlides: HubHeroSlide[] = [
  {
    kicker: "LOCAL KITCHENS. FRESH FLAVOURS.",
    title: <>Your next great meal<br /><span>is just around the corner.</span></>,
    description: "Find restaurants and local kitchens serving meals, grills and favourites near you.",
    primary: "Explore Restaurants",
    primaryHref: "#restaurant-list-title",
    secondary: "Browse Food",
    secondaryHref: "#restaurant-list-title",
    image: "https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1600&q=85",
    alt: "A table of freshly prepared meals",
    KickerIcon: Utensils,
  },
  {
    kicker: "SOMETHING DELICIOUS IS NEARBY",
    title: <>Cravings, meet<br /><span>your local favourites.</span></>,
    description: "Browse local menus for African dishes, quick bites and freshly made treats.",
    primary: "Find a Restaurant",
    primaryHref: "#restaurant-list-title",
    secondary: "See Popular Kitchens",
    secondaryHref: "#restaurant-list-title",
    image: "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=1600&q=85",
    alt: "A colourful freshly prepared local meal",
    KickerIcon: CookingPot,
  },
  {
    kicker: "MEALS, GRILLS AND SWEET TREATS",
    title: <>Make today<br /><span>a little more tasty.</span></>,
    description: "From hearty meals to bakery favourites, discover food made by kitchens around you.",
    primary: "Browse Local Menus",
    primaryHref: "#restaurant-list-title",
    secondary: "Explore Food Options",
    secondaryHref: "#restaurant-list-title",
    image: "https://images.unsplash.com/photo-1555507036-ab1f4038808a?auto=format&fit=crop&w=1600&q=85",
    alt: "Freshly baked pastries ready to serve",
    KickerIcon: ChefHat,
  },
];

export const storageHeroSlides: HubHeroSlide[] = [
  {
    kicker: "SPACE FOR YOUR INVENTORY",
    title: <>Find storage<br /><span>close to your customers.</span></>,
    description: "Explore nearby spaces for inventory, business supplies and goods that need a secure place.",
    primary: "Explore Storage Spaces",
    primaryHref: "#storage-list-title",
    secondary: "Browse Available Space",
    secondaryHref: "#storage-list-title",
    image: "/hero-storage.webp",
    alt: "Storage facility with organized goods",
    KickerIcon: Warehouse,
  },
  {
    kicker: "STORE CLOSER. DELIVER FASTER.",
    title: <>Room for your goods.<br /><span>Reach for your business.</span></>,
    description: "Find practical storage options to keep stock accessible and operations moving.",
    primary: "Find a Space",
    primaryHref: "#storage-list-title",
    secondary: "See Storage Options",
    secondaryHref: "#storage-list-title",
    image: "https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=1600&q=85",
    alt: "Clean warehouse storage aisles",
    KickerIcon: Boxes,
  },
  {
    kicker: "A PLACE FOR WHAT YOU'RE GROWING",
    title: <>Make more room<br /><span>for what comes next.</span></>,
    description: "Compare local storage spaces for your inventory and find a place that fits your needs.",
    primary: "Browse Local Spaces",
    primaryHref: "#storage-list-title",
    secondary: "Explore Storage",
    secondaryHref: "#storage-list-title",
    image: "https://images.unsplash.com/photo-1565610222536-ef125c59da2e?auto=format&fit=crop&w=1600&q=85",
    alt: "Secure storage shelves with boxes and supplies",
    KickerIcon: House,
  },
];

export const earnHeroSlides: HubHeroSlide[] = [
  {
    kicker: "GROW WITH SPACIMORE",
    title: <>Your network can<br /><span>open new opportunities.</span></>,
    description: "Explore ways to earn by connecting people, sharing products or growing your business.",
    primary: "Explore Opportunities",
    primaryHref: "#earning-opportunities",
    secondary: "Get Started",
    secondaryHref: "/signup",
    image: "/hero-agent.webp",
    alt: "A local agent helping people discover opportunities",
    KickerIcon: CircleDollarSign,
  },
  {
    kicker: "SHARE PRODUCTS. EARN REWARDS.",
    title: <>Share what you love.<br /><span>Earn as you connect.</span></>,
    description: "Recommend products and share your links with people who may be looking for them.",
    primary: "Learn About Referrals",
    primaryHref: "#earning-opportunities",
    secondary: "Join SpaciMore",
    secondaryHref: "/signup",
    image: "/hero-affiliate.webp",
    alt: "A person sharing product recommendations online",
    KickerIcon: Link2,
  },
  {
    kicker: "BUILD YOUR BUSINESS WITH US",
    title: <>Bring your skills<br /><span>and business online.</span></>,
    description: "Create a seller or artisan profile and help more customers discover what you offer.",
    primary: "Become a Seller",
    primaryHref: "/signup?role=seller",
    secondary: "Offer Your Skills",
    secondaryHref: "/signup",
    image: "/hero-rewards.webp",
    alt: "SpaciMore rewards and opportunities for growing businesses",
    KickerIcon: Store,
  },
];

