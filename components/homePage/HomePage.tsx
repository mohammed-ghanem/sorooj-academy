import HeroSection from "./HeroSection"
import StatusSection from "./StatusSection"
import AboutSection from "./AboutSection"
import WhySection from "./WhySection"
import OurGoals from "./OurGoals"
import StudyMethod from "./StudyMethod"
import StudyTerms from "./StudyTerms"
import Ads from "@/components/ads/Ads"


const HomePage = () => {
  return (
    <div>
      <Ads />
      <HeroSection />
      <StatusSection/>
      <AboutSection/>
      <WhySection/>
      <OurGoals/>
      <StudyMethod/>
      <StudyTerms/>
    </div>
  )
}

export default HomePage