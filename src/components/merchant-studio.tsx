"use client";

import Image from "next/image";
import { useState } from "react";
import "./merchant-studio.css";

const subscriptionPlans = [
  {
    name: "The Passive Space",
    image: "/the passive space.svg",
  },
  {
    name: "The Active Hub",
    image: "/The active hub.svg",
  },
  {
    name: "HFC Full Package",
    image: "/HFC full package.svg",
  },
  {
    name: "SFC Premium Merchant",
    image: "/sfc premium merchant.svg",
  },
];

export function MerchantStudio() {
  const [selectedPlan, setSelectedPlan] = useState<string | null>(null);

  return (
    <section aria-labelledby="merchant-studio-plans-title" className="merchant-studio-content">
      <header className="merchant-studio-header">
        <div>
          <h2 id="merchant-studio-plans-title">Choose a plan</h2>
          <p>Select the subscription that best fits your fulfillment needs.</p>
        </div>
      </header>

      <div aria-label="Subscription plans" className="merchant-studio-plans">
        {subscriptionPlans.map((plan) => (
          <button
            aria-label={`Select ${plan.name}`}
            aria-pressed={selectedPlan === plan.name}
            className={`merchant-studio-plan${selectedPlan === plan.name ? " is-selected" : ""}`}
            key={plan.name}
            onClick={() => setSelectedPlan(plan.name)}
            type="button"
          >
            <Image alt="" height={926} src={plan.image} width={606} />
          </button>
        ))}
      </div>

      {selectedPlan ? (
        <p aria-live="polite" className="merchant-studio-selection">
          {selectedPlan} selected
        </p>
      ) : null}
    </section>
  );
}
