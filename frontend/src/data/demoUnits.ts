
export interface DemoUnit {
  id: string
  floor: number
  name: string
  areaSqFt: number
  valuationInPaise: number
  tokenPriceInPaise: number
  totalSupply: number
  availableSupply: number
  occupancy: number
  status: 'AVAILABLE' | 'RESERVED' | 'SOLD OUT'
  illustrativeMonthlyRentInPaise: number
}

export const demoUnits: DemoUnit[] = [
  {
    id: 'A-0801',
    floor: 8,
    name: 'North Wing · Office 01',
    areaSqFt: 1250,
    valuationInPaise: 2500000000,
    tokenPriceInPaise: 100000,
    totalSupply: 10000,
    availableSupply: 8500,
    occupancy: 92,
    status: 'AVAILABLE',
    illustrativeMonthlyRentInPaise: 17500000,
  },
  {
    id: 'A-0802',
    floor: 8,
    name: 'North Wing · Office 02',
    areaSqFt: 980,
    valuationInPaise: 1960000000,
    tokenPriceInPaise: 100000,
    totalSupply: 10000,
    availableSupply: 6200,
    occupancy: 85,
    status: 'AVAILABLE',
    illustrativeMonthlyRentInPaise: 14000000,
  },
  {
    id: 'A-0803',
    floor: 8,
    name: 'South Wing · Office 03',
    areaSqFt: 1500,
    valuationInPaise: 3000000000,
    tokenPriceInPaise: 100000,
    totalSupply: 10000,
    availableSupply: 0,
    occupancy: 100,
    status: 'SOLD OUT',
    illustrativeMonthlyRentInPaise: 21000000,
  },
]
