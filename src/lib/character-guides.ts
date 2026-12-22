// 공식 캐릭터 가이드의 프로필 번호와 원본 이미지 키. 작품 연결에는 사용하지 않는다.
const characterBase = "https://trimage.rhaon.co.kr/images/trintro/character";

function guide(id: number, square: string, main: string, summary: string) {
  return {
    url: "https://tr.rhaon.co.kr/guides/character/" + id,
    icon: `${characterBase}/squareImageUrl/${square}.png`,
    image: `${characterBase}/mainImageUrl/${main}.png`,
    summary,
  };
}

export const characterGuides: Partial<Record<string, ReturnType<typeof guide>>> = {
  라라: guide(62, "3Cfrg2HH9rbhm9CZwX4xjr", "1zVkEOrcD4zOYIee12EDU1", "사브리나에게 기쁨의 힘을 물려받은 동화나라의 공주"),
  하랑: guide(61, "3GcSS9mz5bSq8rXgBHZZid", "2mAf0yj6R4IfrS5cSEWYZO", "운명을 거스른 대가로 명부를 관리하는 저승차사"),
  카인: guide(39, "5GIseUHSs4bpwilefEC0YK", "2hvFmwPI4bDrS4gvUOnbT8", "엔젤시티에서 온 견습 사제"),
  엘림스: guide(38, "1v3V6jk7b82DrWwPaiG6fi", "2d8NfCsBO9RRDObt3pw8NA", "웃는 가면을 쓴 감정의 제도의 아티팩터"),
  아벨: guide(53, "49QQwGHGE71H1nRKZD7tl0", "6aKTpii4ZBb0VoOTQVWdGl", "분노하면 늑대로 변하는 소년"),
  베라: guide(55, "31vhJkhO7t5FUvgy5LNS3e", "0zYZtZ6Bi2a3qGREzIoRDW", "뱀파이어 귀족 가문에서 자란 소녀"),
  "블러디 베라": guide(64, "0jrzQ2oZGzdw4xMAchsuDe", "3lrkoIsAeBfIaOLwbbyuQi", "카인의 반전의 힘으로 모습을 드러낸 베라의 슬픔"),
  연오: guide(63, "1BrfD9m1ogHOCWJgdPikIC", "04Q0mPr5GDo6APqm6g9B0R", "노리개에 갇혀 있다가 런너들의 도움으로 깨어난 성주신"),
  로로아: guide(40, "3TFYfEEHOoHpFB5kQEUyz6", "5IAh7O5hVQ8GVCoZHoO8QB", "영혼으로 가면을 만드는 요정. 고양이 슈슈와 함께 다닌다."),
  시오넬: guide(65, "5uRhftITl1KdRBVGNDKkZu", "2inY3I5xE12OZI8sx8ergC", "물의 정령 네레이드가 선택한 기쁨의 왕국 왕자"),
  담연: guide(66, "1TP3WjScguLXKH4jEf5l64", "2Zwp1XPMDXuUQZe0U1S5DH", "저승컴퍼니에서 부장을 맡은 저승차사"),
  오공: guide(56, "2fXrhoPhInXsGVOMWbArKn", "1eizk8NGhPkf9ACNxxxGxI", "동화나라에 떨어진 비석에서 나타난 모험가"),
  시호: guide(57, "5yMydPmpk9rAZ83bnUh6uT", "1Agm7jX5kvCMRnPNCJrhmL", "동물과 대화하는 판도라 아일랜드의 수호자"),
  카이: guide(50, "2OPjzVuHxAohEITBGnhI0R", "1U5DsjyHcw6jJWeVCWVqGN", "소외된 이들의 감정이 모여 태어난 어둠의 아이"),
  R: guide(60, "5MATj9iGnnPuoBqq2ROamF", "2GiN2A7Dx7Jb6hQgyS2INF", "닥터헬이 호러파크에서 만든 인조인간"),
  마키: guide(46, "7hrjXF8Azbiao4vxU81ULV", "3zvmI6E3UC0QjRzyTk8klP", "어린 시절부터 영혼을 볼 수 있었던 아이"),
  러프: guide(47, "5U70EjUDwLZFRR0yUf2Uyl", "0jkklUKInGA3hjbxa3DxDQ", "사고를 겪은 뒤 몸이 반대로 움직이는 바이크 소년"),
  히든러프: guide(48, "5hFs2pYYQyvNNOKNOk1Cdb", "6etwAjd6vkweX9yFCLhi5T", "미야의 소원이 불러온 다른 차원의 러프"),
  바다: guide(49, "2y0XN3zed1KbgXwlW3HAjO", "2lkMaa0MDuzCZ2pC8zdwGz", "고향인 곰 발바닥 섬을 구하기 위해 대회에 나선 소녀"),
  하루: guide(54, "6jWkKBbOzVoPwkqrNOhqND", "1XmSU4WPalll5QYfQi4Pbj", "악의 기운을 품고 태어나 어둠 속에서 자란 아이"),
};

export function displayName(name: string) {
  return name === "오공" ? "손오공" : name === "엘림스" ? "엘림스 스마일" : name;
}
