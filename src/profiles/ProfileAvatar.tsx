import { initial, type Profile } from './profiles'

export function Avatar({ profile, size }: { profile: Pick<Profile, 'name' | 'color' | 'avatar'>; size: number }) {
  return (
    <span className="grid shrink-0 place-items-center overflow-hidden rounded-full leading-none font-semibold text-[#0b0c0d]" style={{ width: size, height: size, fontSize: Math.round(size * 0.37), background: profile.color }}>
      {profile.avatar ? <img src={profile.avatar} alt="" className="size-full object-cover" /> : initial(profile.name)}
    </span>
  )
}
