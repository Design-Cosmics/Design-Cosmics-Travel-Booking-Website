import { BookingProvider } from "@/store/booking";
import { Header } from "@/components/chrome/Header";
import { Preloader } from "@/components/chrome/Preloader";
import { FlightLayer } from "@/components/chrome/FlightLayer";
import { StepIndicator } from "@/components/chrome/StepIndicator";
import { Journey } from "@/components/sections/Journey";
import { Cabins } from "@/components/sections/Cabins";
import { Interiors } from "@/components/sections/Interiors";
import { Observatory } from "@/components/sections/Observatory";
import { Booking } from "@/components/sections/Booking";
import { Footer } from "@/components/sections/Footer";

export default function Home() {
  return (
    <BookingProvider>
      <Header />
      <main>
        {/* 1–3: hero, aircraft showcase, cutaway & seat selection */}
        <Journey />
        {/* 4: cabin exploration */}
        <Cabins />
        {/* 5: luxury interior */}
        <Interiors />
        {/* 6: the Observatory */}
        <Observatory />
        {/* 7: booking */}
        <Booking />
      </main>
      <Footer />
      <FlightLayer />
      <StepIndicator />
      <Preloader />
    </BookingProvider>
  );
}
