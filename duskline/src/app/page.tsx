import { BookingProvider } from "@/store/booking";
import { Header } from "@/components/chrome/Header";
import { SmoothScroll } from "@/components/chrome/SmoothScroll";
import { Preloader } from "@/components/chrome/Preloader";
import { FlightLayer } from "@/components/chrome/FlightLayer";
import { StepIndicator } from "@/components/chrome/StepIndicator";
import { Journey } from "@/components/sections/Journey";
import { FlightFilm } from "@/components/sections/FlightFilm";
import { Cabins } from "@/components/sections/Cabins";
import { CabinWalk } from "@/components/sections/CabinWalk";
import { Interiors } from "@/components/sections/Interiors";
import { Observatory } from "@/components/sections/Observatory";
import { DuskMenu } from "@/components/sections/DuskMenu";
import { Destinations } from "@/components/sections/Destinations";
import { Booking } from "@/components/sections/Booking";
import { Footer } from "@/components/sections/Footer";

export default function Home() {
  return (
    <BookingProvider>
      <Header />
      <main>
        {/* 1–3: hero, aircraft showcase, cutaway & seat selection */}
        <Journey />
        {/* The Journey: continuous scroll-driven flight film */}
        <FlightFilm />
        {/* 4: cabin exploration */}
        <Cabins />
        {/* Virtual cabin walkthrough */}
        <CabinWalk />
        {/* 5: luxury interior */}
        <Interiors />
        {/* 6: the Observatory */}
        <Observatory />
        {/* In-flight dining timeline */}
        <DuskMenu />
        {/* Destination globe */}
        <Destinations />
        {/* 7: booking */}
        <Booking />
      </main>
      <Footer />
      <FlightLayer />
      <StepIndicator />
      <Preloader />
      <SmoothScroll />
    </BookingProvider>
  );
}
