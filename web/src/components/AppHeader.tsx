import ThemeToggle from "./ThemeToggle";
import TopBar from "./TopBar";
import ProfileMenu from "./ProfileMenu";

export default function AppHeader() {
  return (
    <TopBar>
      <ThemeToggle />
      <ProfileMenu />
    </TopBar>
  );
}
