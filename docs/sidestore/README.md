# SideStore without LocalDevVPN (Clash Mi loopback)

LocalDevVPN was removed from the App Store in December 2026. Clash Mi (free, App Store) can do the
same job: its mihomo core has `tun.loopback-address`, which hands connections for 10.7.0.1 back to the
iPhone.

1. Install **Clash Mi** from the App Store.
2. In Clash Mi, add a profile from this URL:
   `https://raw.githubusercontent.com/boyeojulgae/mumblo/main/docs/sidestore/loopback.yaml`
3. Select the profile and connect. Turn off any other VPN (WireGuard, LocalDevVPN, StosVPN) first.
4. Open SideStore and tap **Refresh All**.

Only 10.7.x.x goes through the tunnel; everything else uses the normal connection and no proxy.
