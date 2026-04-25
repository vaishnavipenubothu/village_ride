type MockUser = { id: string; email: string };
type MockSession = { user: MockUser };
export type RideRecord = {
  id: string;
  rider_id: string;
  driver_id: string | null;
  pickup_location: string;
  destination: string;
  distance_km: number;
  base_fare: number;
  time_multiplier: number;
  weather_multiplier: number;
  final_fare: number;
  weather_condition: string;
  otp_code: string;
  status: "requested" | "accepted" | "ongoing" | "completed" | "cancelled";
  rating?: number;
  created_at: string;
};
type PricingConfig = {
  id: string;
  base_fare: number;
  rate_per_km: number;
  night_multiplier: number;
  evening_multiplier: number;
  rain_multiplier: number;
  storm_multiplier: number;
  updated_at?: string;
};

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3001";

async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });

  if (!response.ok) {
    let message = "Request failed";
    try {
      const err = await response.json();
      message = err.message || message;
    } catch {
      // Ignore parse errors and use fallback message.
    }
    throw new Error(message);
  }

  if (response.status === 204) {
    return undefined as T;
  }
  return (await response.json()) as T;
}

function emitUpdated() {
  try {
    window.dispatchEvent(new Event("rr_mock_backend_updated"));
  } catch {
    // noop
  }
}

export const mockBackend = {
  async authGetSession(): Promise<{ data: { session: MockSession | null } }> {
    const data = await apiRequest<{ session: MockSession | null }>("/api/auth/session");
    return { data };
  },

  async authSignOut(): Promise<void> {
    await apiRequest("/api/auth/signout", { method: "POST" });
    emitUpdated();
  },

  async authSignUp(params: {
    email: string;
    password: string;
    fullName: string;
    role: "rider" | "driver" | "admin";
    vehicleDetails?: { vehicle_type: string; vehicle_model: string; vehicle_number: string };
  }): Promise<{ data: { user: MockUser } }> {
    const data = await apiRequest<{ user: MockUser }>("/api/auth/signup", {
      method: "POST",
      body: JSON.stringify(params),
    });
    emitUpdated();
    return { data };
  },

  async authSignInWithPassword(params: {
    email: string;
    password: string;
    role?: "rider" | "driver";
    vehicleDetails?: { vehicle_type?: string; vehicle_model?: string; vehicle_number?: string };
  }): Promise<{ data: { user: MockUser } }> {
    const data = await apiRequest<{ user: MockUser }>("/api/auth/signin", {
      method: "POST",
      body: JSON.stringify(params),
    });
    emitUpdated();
    return { data };
  },

  async getRole(userId: string): Promise<{ data: { role: string | null } }> {
    const data = await apiRequest<{ role: string | null }>(`/api/roles/${userId}`);
    return { data };
  },

  async getRidesByRider(riderId: string): Promise<{ data: RideRecord[] }> {
    const data = await apiRequest<{ rides: RideRecord[] }>(`/api/rides?riderId=${encodeURIComponent(riderId)}`);
    return { data: data.rides };
  },

  async getRidesByDriver(driverId: string): Promise<{ data: RideRecord[] }> {
    const data = await apiRequest<{ rides: RideRecord[] }>(`/api/rides?driverId=${encodeURIComponent(driverId)}`);
    return { data: data.rides };
  },

  async getRequestedRides(): Promise<{ data: RideRecord[] }> {
    const data = await apiRequest<{ rides: RideRecord[] }>("/api/rides?status=requested");
    return { data: data.rides };
  },

  async getAllRides(): Promise<{ data: RideRecord[] }> {
    const data = await apiRequest<{ rides: RideRecord[] }>("/api/rides");
    return { data: data.rides };
  },

  async insertRide(ride: Omit<RideRecord, "id" | "created_at" | "driver_id">): Promise<void> {
    await apiRequest("/api/rides", {
      method: "POST",
      body: JSON.stringify(ride),
    });
    emitUpdated();
  },

  async updateRide(rideId: string, patch: Partial<RideRecord>): Promise<void> {
    await apiRequest(`/api/rides/${rideId}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
    emitUpdated();
  },

  async getPricingConfig(): Promise<{ data: PricingConfig | null }> {
    const data = await apiRequest<{ pricing: PricingConfig | null }>("/api/pricing-config");
    return { data: data.pricing };
  },

  async updatePricingConfig(patch: Partial<PricingConfig>): Promise<void> {
    await apiRequest("/api/pricing-config", {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
    emitUpdated();
  },
};

