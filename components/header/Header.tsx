import { cookies } from "next/headers";
import Navbar from "./Navbar";
import TopNotifcationHeader from "./TopNotifcationHeader";

const Header = async () => {
  const jar = await cookies();
  const loggedIn = Boolean(jar.get("access_token")?.value);

  return (
    <div className="w-full">
      <TopNotifcationHeader initialLoggedIn={loggedIn} />
      <Navbar />
    </div>
  );
};

export default Header;
