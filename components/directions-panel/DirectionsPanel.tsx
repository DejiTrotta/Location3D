/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import React from 'react';
import { useMapStore } from '@/lib/state';
import './DirectionsPanel.css';

/**
 * A component that displays step-by-step directions for the planned itinerary.
 * It is only visible when there is a valid route with at least two locations.
 */
export default function DirectionsPanel() {
  const routeInfo = useMapStore(state => state.routeInfo);

  if (!routeInfo || routeInfo.legs.length === 0) {
    return null;
  }

  return (
    <div className="directions-panel">
      <h3>Directions</h3>
      <div className="directions-content">
        {routeInfo.legs.map((leg, legIndex) => (
          <div key={legIndex} className="directions-leg">
            <h4>
              Leg {legIndex + 1}: {leg.start_address.split(',')[0]} to{' '}
              {leg.end_address.split(',')[0]}
            </h4>
            <div className="leg-summary">
              {leg.distance?.text} &middot; {leg.duration?.text}
            </div>
            <ol className="directions-steps">
              {leg.steps.map((step, stepIndex) => (
                <li
                  key={stepIndex}
                  dangerouslySetInnerHTML={{ __html: step.instructions }}
                />
              ))}
            </ol>
          </div>
        ))}
      </div>
    </div>
  );
}
