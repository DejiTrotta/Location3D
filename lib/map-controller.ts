/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
/**
 * Copyright 2024 Google LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import { Map3DCameraProps } from '@/components/map-3d';
import { lookAtWithPadding } from './look-at';
import { MapMarker, useMapStore } from './state';

type MapControllerDependencies = {
  map: google.maps.maps3d.Map3DElement;
  maps3dLib: google.maps.Maps3DLibrary;
  elevationLib: google.maps.ElevationLibrary;
  routesLib: google.maps.RoutesLibrary;
  geometryLib: google.maps.GeometryLibrary;
};

/**
 * A controller class to centralize all interactions with the Google Maps 3D element.
 */
export class MapController {
  private map: google.maps.maps3d.Map3DElement;
  private maps3dLib: google.maps.Maps3DLibrary;
  private elevationLib: google.maps.ElevationLibrary;
  private routesLib: google.maps.RoutesLibrary;
  private geometryLib: google.maps.GeometryLibrary;
  private polylines: google.maps.Polyline[] = [];
  private animationFrameId: number | null = null;

  constructor(deps: MapControllerDependencies) {
    this.map = deps.map;
    this.maps3dLib = deps.maps3dLib;
    this.elevationLib = deps.elevationLib;
    this.routesLib = deps.routesLib;
    this.geometryLib = deps.geometryLib;
  }

  /**
   * Clears all child elements (like markers and polylines) from the map.
   */
  clearMap() {
    this.map.innerHTML = '';
    // Clear old polylines if they exist
    this.polylines.forEach(p => p.setMap(null));
    this.polylines = [];
    useMapStore.getState().setRouteInfo(null);
    this.cancelAnimation();
  }

  /**
   * Adds a list of markers to the map.
   * @param markers - An array of marker data to be rendered.
   */
  addMarkers(markers: MapMarker[]) {
    for (const markerData of markers) {
      const marker = new this.maps3dLib.Marker3DInteractiveElement({
        position: markerData.position,
        altitudeMode: 'RELATIVE_TO_MESH',
        label: markerData.showLabel ? markerData.label : null,
        title: markerData.label,
        drawsWhenOccluded: true,
      });
      this.map.appendChild(marker);
    }
  }

  /**
   * Animate the camera to a specific set of camera properties.
   * @param cameraProps - The target camera position, range, tilt, etc.
   */
  flyTo(cameraProps: Map3DCameraProps) {
    this.cancelAnimation();
    this.map.flyCameraTo({
      durationMillis: 5000,
      endCamera: {
        center: {
          lat: cameraProps.center.lat,
          lng: cameraProps.center.lng,
          altitude: cameraProps.center.altitude,
        },
        range: cameraProps.range,
        heading: cameraProps.heading,
        tilt: cameraProps.tilt,
        roll: cameraProps.roll,
      },
    });
  }

  /**
   * Calculates the optimal camera view to frame a set of entities and animates to it.
   * @param entities - An array of entities to frame (must have a `position` property).
   * @param padding - The padding to apply around the entities.
   */
  async frameEntities(
    entities: { position: { lat: number; lng: number } }[],
    padding: [number, number, number, number],
  ) {
    if (entities.length === 0) return;

    const elevator = new this.elevationLib.ElevationService();
    const cameraProps = await lookAtWithPadding(
      entities.map(e => e.position),
      elevator,
      0, // heading
      padding,
    );

    this.flyTo({
      center: {
        lat: cameraProps.lat,
        lng: cameraProps.lng,
        altitude: cameraProps.altitude,
      },
      range: cameraProps.range + 1000, // Add a bit of extra range
      heading: cameraProps.heading,
      tilt: cameraProps.tilt,
      roll: 0,
    });
  }

  /**
   * Calculates and displays a route between all markers in the itinerary.
   * It uses the first marker as the origin, the last as the destination,
   * and all markers in between as waypoints.
   * @param markers - An ordered array of markers representing the itinerary.
   */
  async addItineraryRoute(markers: MapMarker[]) {
    if (markers.length < 2 || !this.routesLib) {
      useMapStore.getState().setRouteInfo(null);
      return;
    }

    const directionsService = new this.routesLib.DirectionsService();

    const request: google.maps.DirectionsRequest = {
      origin: markers[0].position,
      destination: markers[markers.length - 1].position,
      waypoints: markers.slice(1, -1).map(marker => ({
        location: marker.position,
        stopover: true,
      })),
      travelMode: google.maps.TravelMode.DRIVING,
    };

    try {
      const result = await directionsService.route(request);
      if (result && result.routes && result.routes.length > 0) {
        const route = result.routes[0];
        if (route && route.overview_path) {
          // Create polyline using the new 3D map polyline element
          const polylineElement = new this.maps3dLib.Polyline3DElement({
            path: route.overview_path,
            strokeColor: '#8AB4F8',
            strokeOpacity: 0.8,
            strokeWeight: 6,
            altitudeMode: 'RELATIVE_TO_MESH',
          });
          this.map.appendChild(polylineElement);
          useMapStore.getState().setRouteInfo({ legs: route.legs });
        }
      }
    } catch (error) {
      console.error('Directions request failed:', error);
      useMapStore.getState().setRouteInfo(null);
    }
  }


  /**
   * Gets the current center position of the map camera.
   * @returns The current camera center position or null if not available.
   */
  getCurrentCenter(): { lat: number; lng: number; altitude: number } | null {
    try {
      const camera = this.map.camera;
      if (camera && camera.center) {
        return {
          lat: camera.center.lat,
          lng: camera.center.lng,
          altitude: camera.center.altitude || 0
        };
      }
    } catch (error) {
      console.warn('Could not get current camera center:', error);
    }
    return null;
  }

  /**
   * Cancels any ongoing camera animation.
   */
  cancelAnimation() {
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
      this.animationFrameId = null;
    }
  }

  /**
   * Animates the camera along the itinerary route and returns a text summary.
   * @param markers - An ordered array of markers for the route.
   * @returns A promise that resolves to a string summarizing the route.
   */
  async playRouteMontage(markers: MapMarker[]): Promise<string> {
    if (markers.length < 2 || !this.routesLib || !this.geometryLib) {
      return "I'm sorry, I can't create the route montage right now.";
    }
    
    this.cancelAnimation();

    const directionsService = new this.routesLib.DirectionsService();

    // Fetch all route segments using modern Promise-based API
    const routePromises = [];
    for (let i = 0; i < markers.length - 1; i++) {
      const request: google.maps.DirectionsRequest = {
        origin: markers[i].position,
        destination: markers[i + 1].position,
        travelMode: google.maps.TravelMode.DRIVING,
      };
      routePromises.push(
        directionsService.route(request).catch(error => {
          console.error(`Directions request failed:`, error);
          return null;
        })
      );
    }

    try {
      const routeResults = await Promise.all(routePromises);
      const validResults = routeResults.filter((r): r is google.maps.DirectionsResult => r !== null);

      if (validResults.length === 0) {
        return "I couldn't calculate the routes for the montage.";
      }
      
      const fullPath = validResults.flatMap(r => r.routes[0].overview_path);
      if (fullPath.length === 0) return "The route path is empty.";

      // Generate turn-by-turn summary
      let turnByTurnSummary = "Here's a summary of your trip: ";
      validResults.forEach((result, index) => {
        const leg = result.routes[0].legs[0];
        turnByTurnSummary += `Leg ${index + 1} is about ${leg.distance?.text} and should take around ${leg.duration?.text}. `;
      });


      // Animate along the path
      const totalSteps = fullPath.length;
      const animationSpeedFactor = 50; // Lower is faster
      const animationDuration = totalSteps * animationSpeedFactor;
      const startTime = performance.now();

      const animate = (now: number) => {
        const elapsedTime = now - startTime;
        const progress = Math.min(elapsedTime / animationDuration, 1);
        const currentStep = Math.floor(progress * (totalSteps - 1));

        if (currentStep >= totalSteps - 2 || !this.animationFrameId) {
          this.animationFrameId = null;
          return; // End animation
        }

        const currentPoint = fullPath[currentStep];
        const nextPoint = fullPath[currentStep + 1];
        
        const heading = this.geometryLib.spherical.computeHeading(
          currentPoint,
          nextPoint
        );

        const cameraOptions = {
          center: {
            lat: currentPoint.lat(),
            lng: currentPoint.lng(),
            altitude: 150, // Fly close to the ground
          },
          range: 600,
          tilt: 75,
          heading: heading,
          roll: 0
        };

        // Directly assign properties for smooth animation
        Object.assign(this.map, cameraOptions);

        if (this.animationFrameId) { // Check if animation was cancelled
          this.animationFrameId = requestAnimationFrame(animate);
        }
      };

      this.animationFrameId = requestAnimationFrame(animate);
      return turnByTurnSummary;
    } catch (error) {
      console.error('Failed to create route montage:', error);
      return "Sorry, I couldn't generate the route montage.";
    }
  }
}