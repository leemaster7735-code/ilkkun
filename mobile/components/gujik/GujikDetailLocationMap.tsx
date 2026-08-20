/**
 * 구직 상세 전용 지도 — JobLocationMap 공유 엔진, props·분기는 구직 SSOT만 사용.
 * 주소·좌표가 없어도 기본 지도는 표시하고, 해석 실패 시 상단 배너로 안내합니다.
 */
import React from 'react';
import JobLocationMap from '../common/map/JobLocationMap';
import { ILKKUN_MAP_SLOT_HEIGHT } from '../../constants/mapUi';
import type { GujikDetailMapResolvedState } from '../../services/gujik/gujikMatchMap';
import type { MemberSignupGeo } from '../../services/gujik/gujikListingAddresses';

export type GujikDetailLocationMapProps = {
  isOwner: boolean;
  mapState: GujikDetailMapResolvedState;
};

/** JobLocationMap·다른 메뉴 등록 폼과 동일한 기본 중심 */
const GUJIK_MAP_FALLBACK_ADDRESS = '서울 강남구 역삼동 123-45';

function MapNoticeBanner({ children }: { children: React.ReactNode }) {
  return (
    <div
      className="pointer-events-none absolute left-2 right-2 top-2 z-[19] rounded-lg border border-amber-500/35 bg-amber-950/92 px-2 py-1.5 text-center text-[9px] font-bold leading-snug text-amber-100/95 shadow-lg backdrop-blur-sm"
      role="status"
    >
      {children}
    </div>
  );
}

const GujikDetailLocationMap: React.FC<GujikDetailLocationMapProps> = ({ isOwner, mapState }) => {
  const {
    plan,
    registrantAddress,
    viewerAddress,
    registrantCoords,
    viewerCoords,
    mapAddressReady,
    showMapLoading,
    viewerEndpointMissing,
    showTwoPointMap,
    addressUnresolved,
  } = mapState;

  if (showMapLoading) {
    return (
      <div
        className="flex items-center justify-center text-[11px] text-cyan-200/80"
        style={{ height: ILKKUN_MAP_SLOT_HEIGHT }}
      >
        지도 주소 불러오는 중…
      </div>
    );
  }

  if (!mapAddressReady) {
    return (
      <div
        className="flex items-center justify-center text-[11px] text-cyan-200/80"
        style={{ height: ILKKUN_MAP_SLOT_HEIGHT }}
      >
        지도 준비 중…
      </div>
    );
  }

  const showAddressBanner = addressUnresolved;
  const showViewerBanner = !isOwner && viewerEndpointMissing && !addressUnresolved;

  if (isOwner) {
    const pinAddress =
      plan.pinAddress || registrantAddress || GUJIK_MAP_FALLBACK_ADDRESS;
    const pinCoords: MemberSignupGeo | undefined = plan.pinCoords || registrantCoords;

    return (
      <div className="relative isolate w-full min-w-0" style={{ minHeight: ILKKUN_MAP_SLOT_HEIGHT }}>
        <JobLocationMap
          address={pinAddress}
          geocodeAddress={pinAddress}
          destinationCoords={pinCoords}
          routeLineHidden
          infoBadgeLabel="출발지"
          badgeStyle="folderTab"
          chrome="listingDetail"
          height={ILKKUN_MAP_SLOT_HEIGHT}
          className="relative isolate w-full min-h-[300px] min-w-0"
        />
        {showAddressBanner ? (
          <MapNoticeBanner>
            가입 주소를 불러오지 못해 기본 위치로 표시합니다. 내 정보에서 주소를 확인해 주세요.
          </MapNoticeBanner>
        ) : null}
      </div>
    );
  }

  const destLine = viewerAddress || plan.pinAddress || '';
  const destCoords = viewerCoords || plan.pinCoords;
  const originLine = registrantAddress || plan.originAddress || '';
  const originCoordsResolved = registrantCoords || plan.originCoords;

  const twoPoint = showTwoPointMap && Boolean(originLine || originCoordsResolved);

  let mapDestLine = destLine || originLine || GUJIK_MAP_FALLBACK_ADDRESS;
  let mapDestCoords: MemberSignupGeo | undefined = destCoords || originCoordsResolved;
  let mapOriginLine: string | undefined = twoPoint ? originLine : undefined;
  let mapOriginCoords: MemberSignupGeo | undefined = twoPoint ? originCoordsResolved : undefined;
  let badgeLabel = plan.badgeLabel;

  if (!destLine && !destCoords && (originLine || originCoordsResolved)) {
    mapDestLine = originLine || GUJIK_MAP_FALLBACK_ADDRESS;
    mapDestCoords = originCoordsResolved;
    mapOriginLine = undefined;
    mapOriginCoords = undefined;
    badgeLabel = '출발지';
  }

  if (addressUnresolved) {
    mapDestLine = GUJIK_MAP_FALLBACK_ADDRESS;
    mapDestCoords = undefined;
    mapOriginLine = undefined;
    mapOriginCoords = undefined;
  }

  return (
    <div className="relative isolate w-full min-w-0" style={{ minHeight: ILKKUN_MAP_SLOT_HEIGHT }}>
      <JobLocationMap
        address={mapDestLine}
        geocodeAddress={mapDestLine}
        destinationCoords={mapDestCoords}
        originAddress={mapOriginLine}
        originCoords={mapOriginCoords}
        routeLineHidden={!twoPoint || addressUnresolved}
        infoBadgeLabel={badgeLabel}
        badgeStyle="folderTab"
        chrome="listingDetail"
        height={ILKKUN_MAP_SLOT_HEIGHT}
        className="relative isolate w-full min-h-[300px] min-w-0"
      />
      {showAddressBanner ? (
        <MapNoticeBanner>
          출발·도착 주소를 확인하지 못해 기본 위치로 표시합니다. 가입 주소·내 정보를 확인해 주세요.
        </MapNoticeBanner>
      ) : null}
      {showViewerBanner ? (
        <MapNoticeBanner>
          도착지(열람 회원) 주소를 불러오지 못했습니다. 출발지 또는 기본 위치만 표시합니다.
        </MapNoticeBanner>
      ) : null}
    </div>
  );
};

export default GujikDetailLocationMap;
