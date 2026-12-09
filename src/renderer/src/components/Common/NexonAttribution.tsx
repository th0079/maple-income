import React from 'react'

/** 넥슨 Open API 데이터를 보여 주는 화면 맨 아래 출처 표기 (이용 의무: "Data based on NEXON Open API") */
export default function NexonAttribution(): React.JSX.Element {
  return (
    <p
      data-nexon-attribution
      className="mt-6 text-center text-[10px] text-gray-400 select-none dark:text-gray-500"
    >
      Data based on NEXON Open API
    </p>
  )
}
