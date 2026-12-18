const deliveryCities = [
  { name: "Abuja", latitude: 9.0765, longitude: 7.3986 },
  { name: "Abeokuta", latitude: 7.1475, longitude: 3.3619 },
  { name: "Akure", latitude: 7.2571, longitude: 5.2058 },
  { name: "Asaba", latitude: 6.198, longitude: 6.729 },
  { name: "Benin City", latitude: 6.335, longitude: 5.6037 },
  { name: "Calabar", latitude: 4.9517, longitude: 8.322 },
  { name: "Enugu", latitude: 6.5244, longitude: 7.5105 },
  { name: "Ibadan", latitude: 7.3775, longitude: 3.947 },
  { name: "Ilorin", latitude: 8.4966, longitude: 4.5421 },
  { name: "Jos", latitude: 9.8965, longitude: 8.8583 },
  { name: "Kaduna", latitude: 10.5105, longitude: 7.4165 },
  { name: "Kano", latitude: 12.0022, longitude: 8.592 },
  { name: "Lagos", latitude: 6.5244, longitude: 3.3792 },
  { name: "Maiduguri", latitude: 11.8311, longitude: 13.151 },
  { name: "Makurdi", latitude: 7.7337, longitude: 8.5361 },
  { name: "Minna", latitude: 9.6139, longitude: 6.5569 },
  { name: "Onitsha", latitude: 6.1667, longitude: 6.7833 },
  { name: "Owerri", latitude: 5.4836, longitude: 7.0333 },
  { name: "Port Harcourt", latitude: 4.8156, longitude: 7.0498 },
  { name: "Sokoto", latitude: 13.0059, longitude: 5.2476 },
  { name: "Uyo", latitude: 5.0377, longitude: 7.9128 },
  { name: "Warri", latitude: 5.5167, longitude: 5.75 },
  { name: "Yola", latitude: 9.2035, longitude: 12.4954 },
];

export function findNearestDeliveryCity(latitude: number, longitude: number): string | null {
  const radians = Math.PI / 180;
  let nearestCity: { name: string; distance: number } | null = null;

  for (const city of deliveryCities) {
    const latitudeDifference = (city.latitude - latitude) * radians;
    const longitudeDifference = (city.longitude - longitude) * radians;
    const distance = 6371 * 2 * Math.asin(Math.sqrt(
      Math.sin(latitudeDifference / 2) ** 2 +
      Math.cos(latitude * radians) *
      Math.cos(city.latitude * radians) *
      Math.sin(longitudeDifference / 2) ** 2,
    ));

    if (!nearestCity || distance < nearestCity.distance) {
      nearestCity = { name: city.name, distance };
    }
  }

  return nearestCity && nearestCity.distance <= 100 ? nearestCity.name : null;
}
