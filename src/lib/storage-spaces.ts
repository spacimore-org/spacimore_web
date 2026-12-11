export type StorageSpace = {
  name: string;
  location: string;
  detail: string;
  price: number;
};

export const storageSpaces: StorageSpace[] = [
  { name: "Bodija stock room", location: "Ibadan, Oyo", detail: "48 sqm available", price: 2200 },
  { name: "GRA fulfilment space", location: "Port Harcourt, Rivers", detail: "34 sqm available", price: 3000 },
  { name: "Yaba secure hub", location: "Yaba, Lagos", detail: "48 sqm available", price: 3500 },
  { name: "Wuse merchant store", location: "Wuse, FCT", detail: "22 pallets available", price: 2200 },
  { name: "Ikeja fulfilment hub", location: "Ikeja, Lagos", detail: "30 sqm available", price: 2800 },
  { name: "New Haven stockroom", location: "Enugu, Enugu", detail: "18 sqm available", price: 1800 },
];
