"use client";

import { useActionState } from "react";
import {
  bookShipbubbleRateAction,
  getShipbubbleRatesAction,
  type ShipbubbleBookingState,
  type ShipbubbleRatesState,
} from "./actions";
import { formatNaira, formatStatus } from "./data";

const emptyRates: ShipbubbleRatesState = {};
const emptyBooking: ShipbubbleBookingState = {};

export function ShipbubbleBookingPanel({
  shipmentId,
  bookingState,
  pickupDate,
}: {
  shipmentId: string;
  bookingState: string;
  pickupDate: string;
}) {
  const [ratesState, getRates, ratesPending] = useActionState(getShipbubbleRatesAction, emptyRates);
  const [bookingResult, bookRate, bookingPending] = useActionState(bookShipbubbleRateAction, emptyBooking);
  const canBook = !["booking", "booked", "uncertain"].includes(bookingState) && !bookingResult.done;

  return (
    <section className="operations-panel" aria-labelledby="shipbubble-booking">
      <div className="operations-panel-heading">
        <div>
          <h2 id="shipbubble-booking">Shipbubble delivery</h2>
          <p>Request current courier rates, confirm the packed parcel size, then create a label.</p>
        </div>
        {bookingState !== "not_booked" ? (
          <span className="operations-status status-current">{formatStatus(bookingState)}</span>
        ) : null}
      </div>

      {bookingState === "booked" ? (
        <p className="operations-empty">A Shipbubble label is already attached to this shipment.</p>
      ) : bookingState === "booking" || bookingState === "uncertain" ? (
        <p className="operations-error" role="status">
          The booking outcome is unresolved. Check Shipbubble before attempting another label.
        </p>
      ) : canBook ? (
        <>
          <form action={getRates} className="operations-form">
            <input name="shipmentId" type="hidden" value={shipmentId} />
            <label>
              Seller pickup address override (optional)
              <textarea
                maxLength={1000}
                name="pickup_address"
                placeholder="Leave blank to use the seller’s business address"
                rows={2}
              />
            </label>
            <div className="operations-plan-fields">
              <label>
                Parcel length (cm)
                <input max="100000" min="0.001" name="length_cm" required step="0.001" type="number" />
              </label>
              <label>
                Parcel width (cm)
                <input max="100000" min="0.001" name="width_cm" required step="0.001" type="number" />
              </label>
              <label>
                Parcel height (cm)
                <input max="100000" min="0.001" name="height_cm" required step="0.001" type="number" />
              </label>
              <label>
                Pickup date
                <input defaultValue={pickupDate} name="pickup_date" required type="date" />
              </label>
            </div>
            <p className="operations-empty">
              Item weights and dimensions are read from the order-time product catalog snapshot. Enter the outer dimensions of the packed parcel.
            </p>
            {ratesState.error ? <p className="operations-error" role="alert">{ratesState.error}</p> : null}
            <button className="operations-primary-button" disabled={ratesPending} type="submit">
              {ratesPending ? "Getting courier rates…" : "Get courier rates"}
            </button>
          </form>

          {ratesState.rates?.length ? (
            <div className="operations-shipbubble-rates">
              <p>Package weight: {ratesState.packageWeightKg?.toFixed(3)} kg</p>
              {ratesState.rates.map((rate, index) => (
                <form action={bookRate} className="operations-shipbubble-rate" key={`${rate.courierId}:${rate.serviceCode}:${index}`}>
                  <input name="shipmentId" type="hidden" value={shipmentId} />
                  <input name="quote" type="hidden" value={ratesState.quoteToken ?? ""} />
                  <input name="rateIndex" type="hidden" value={index} />
                  <div>
                    <strong>{rate.courierName}</strong>
                    <span>{formatStatus(rate.serviceCode)} · {formatNaira(rate.feeKobo)}</span>
                    {rate.deliveryEta ? <small>Estimated delivery: {rate.deliveryEta}</small> : null}
                  </div>
                  <button className="operations-primary-button" disabled={bookingPending || !ratesState.quoteToken} type="submit">
                    {bookingPending ? "Creating label…" : "Book this courier"}
                  </button>
                </form>
              ))}
            </div>
          ) : null}
          {bookingResult.error ? <p className="operations-error" role="alert">{bookingResult.error}</p> : null}
          {bookingResult.done ? <p className="operations-empty" role="status">{bookingResult.done}</p> : null}
        </>
      ) : (
        <p className="operations-empty">Shipbubble booking is unavailable after delivery or return.</p>
      )}
    </section>
  );
}
