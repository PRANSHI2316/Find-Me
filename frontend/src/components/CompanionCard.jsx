import { Link } from 'react-router-dom';
import { BadgeCheck, Heart, MapPin, Shield, Star } from 'lucide-react';

export default function CompanionCard({ companion, onBook, onToggleFav }) {
  const photos = Array.isArray(companion.photos) ? companion.photos : [];
  const mainPhoto = photos[0] || '/images/companion-f1.jpg';
  const interests = Array.isArray(companion.interests) ? companion.interests : [];

  return (
    <div className="group flex flex-col overflow-hidden rounded-3xl glass-card-dark card-3d">
      {/* Large Profile Photo with 3D Vignette */}
      <div className="relative aspect-[4/4.4] w-full overflow-hidden bg-slate-900">
        <Link to={`/companion/${companion.id}`} className="block h-full w-full">
          <img
            src={mainPhoto}
            alt={companion.display_name}
            onError={(e) => {
              e.currentTarget.src =
                companion.gender === 'male' ? '/images/companion-m3.jpg' : '/images/companion-f1.jpg';
            }}
            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-108"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#120710] via-transparent to-black/20" />
        </Link>

        {/* Top Badges */}
        <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
          {companion.is_verified && !companion.is_demo ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/90 px-2.5 py-1 text-[11px] font-bold text-white shadow-lg backdrop-blur-md ring-1 ring-white/20">
              <BadgeCheck className="h-3.5 w-3.5" /> ID Verified
            </span>
          ) : !companion.is_demo ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-pink-500/90 px-2.5 py-1 text-[11px] font-bold text-white shadow-lg backdrop-blur-md ring-1 ring-white/20">
              <BadgeCheck className="h-3.5 w-3.5" /> Real Partner
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-amber-300 shadow-lg backdrop-blur-md ring-1 ring-amber-400/30">
              <Shield className="h-3 w-3" /> Demo Profile
            </span>
          )}

          {!companion.is_available && (
            <span className="rounded-full bg-slate-900/85 px-2.5 py-1 text-[11px] font-semibold text-slate-200 ring-1 ring-white/15">
              Paused
            </span>
          )}
        </div>

        {/* Favourite Heart */}
        {onToggleFav && (
          <button
            type="button"
            onClick={() => onToggleFav(companion.id)}
            className="absolute right-3 top-3 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white shadow-lg backdrop-blur-md ring-1 ring-white/20 hover:scale-110 transition-transform"
            aria-label="Toggle Favourite"
          >
            <Heart
              className={`h-4 w-4 ${
                companion.is_favourited ? 'fill-pink-500 text-pink-500' : 'text-white'
              }`}
            />
          </button>
        )}

        {/* Glowing 3D Price Tag Overlay */}
        <div className="absolute bottom-3 left-3 rounded-2xl bg-black/70 px-3.5 py-1.5 shadow-xl backdrop-blur-md ring-1 ring-pink-400/35">
          <span className="text-[11px] font-medium text-pink-200/80">From </span>
          <span className="font-display text-sm font-extrabold text-white">₹{companion.starting_price}</span>
        </div>
      </div>

      {/* Card Body */}
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <Link
              to={`/companion/${companion.id}`}
              className="font-display text-lg font-bold text-white hover:text-pink-400 transition-colors"
            >
              {companion.display_name}, {companion.age}
            </Link>
            <div className="mt-0.5 flex items-center gap-1 text-xs font-medium text-pink-300/80">
              <MapPin className="h-3.5 w-3.5 text-pink-400" />
              <span>{companion.city_name || 'India'}</span>
            </div>
          </div>

          {Number(companion.review_count) > 0 && (
            <div className="flex items-center gap-1 rounded-full bg-amber-400/15 border border-amber-400/30 px-2.5 py-1 text-xs font-semibold text-amber-300">
              <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
              <span>{Number(companion.rating_avg).toFixed(1)}</span>
            </div>
          )}
        </div>

        <p className="mt-2.5 line-clamp-2 text-sm text-slate-300 leading-relaxed">
          {companion.headline}
        </p>

        {/* Colorful Interest Pills */}
        <div className="mt-3 flex flex-wrap gap-1.5">
          {interests.slice(0, 3).map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-white/8 border border-white/10 px-2.5 py-0.5 text-[11px] font-medium text-pink-100"
            >
              {tag}
            </span>
          ))}
        </div>

        {/* 3D Actions */}
        <div className="mt-auto pt-4 flex items-center gap-2.5">
          <Link
            to={`/companion/${companion.id}`}
            className="flex-1 rounded-full border border-white/15 bg-white/5 px-3 py-2.5 text-center text-xs font-semibold text-white hover:border-pink-400/50 hover:bg-white/10 transition-colors"
          >
            View Profile
          </Link>
          <button
            type="button"
            onClick={() => (onBook ? onBook(companion) : null)}
            className="flex-1 rounded-full btn-3d-pink px-3 py-2.5 text-center text-xs font-bold text-white"
          >
            Book Now
          </button>
        </div>
      </div>
    </div>
  );
}
