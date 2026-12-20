import type { ComponentProps, ReactNode } from "react";
import { TripCardPrice } from "./trip-card-price";

export function PublicTourCardFooter({
  action, ...price
}: ComponentProps<typeof TripCardPrice> & { action: ReactNode }) {
  return (
    <div className="public-tour-card-footer">
      <div className="public-tour-card-price"><TripCardPrice {...price} /></div>
      <div className="public-tour-card-action">{action}</div>
    </div>
  );
}
