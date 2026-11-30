import { View } from "react-native";
import { AboutPage } from "./about-page";
import type { SoundSettingsPageProps } from "./common";
import { GeneralPage } from "./general-page";

/** General switches, media pausing, and About, on one page. */
export function SettingsPage(props: SoundSettingsPageProps) {
  return (
    <View style={{ gap: props.layout.compact ? 24 : 32 }}>
      <GeneralPage {...props} />
      <AboutPage {...props} />
    </View>
  );
}
