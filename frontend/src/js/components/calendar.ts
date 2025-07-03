import { CallBackendAPIFunction } from '../api/getApi.js'


document.addEventListener('DOMContentLoaded', () => {
  const months: string[] = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];
  const weekdays: string[] = ['일', '월', '화', '수', '목', '금', '토'];

  const now: Date = new Date();
  let year: number = now.getFullYear();
  let month: number = now.getMonth();
  let selectedDay: number = now.getDate();

  const monthTitle = document.getElementById('monthTitle') as HTMLElement;
  const datesContainer = document.getElementById('datesContainer') as HTMLUListElement;
  const prevBtn = document.getElementById('prevBtn') as HTMLButtonElement;
  const nextBtn = document.getElementById('nextBtn') as HTMLButtonElement;
  const mealSummaryTitle = document.querySelector('#meal-summary .title .today') as HTMLElement;

  // 선택된 날짜에 맞춰 요약 타이틀 갱신
  function updateMealSummaryTitle(year: number, month: number, day: number): void {
    const date = new Date(year, month, day);
    const mName: string = months[date.getMonth()];
    const wName: string = weekdays[date.getDay()];
    mealSummaryTitle.textContent = `${mName} ${day} ${wName}요일`;
  }

  function renderCalendar(): void {
    monthTitle.textContent = `${months[month]} ${year}`;
    datesContainer.innerHTML = '';

    const firstDayIdx: number = new Date(year, month, 1).getDay();
    const daysInMonth: number = new Date(year, month + 1, 0).getDate();
    const daysInPrev: number = new Date(year, month, 0).getDate();

    // 이전달 꼬리
    const prevMonth = month === 0 ? 11 : month - 1;
    const prevYear = month === 0 ? year - 1 : year;
    for (let i = firstDayIdx - 1; i >= 0; i--) {
      const dayNum = daysInPrev - i;
      const li = document.createElement('li');
      li.className = 'other-month';
      li.textContent = dayNum.toString();
      if (new Date(prevYear, prevMonth, dayNum).getDay() === 0) {
        li.classList.add('sun');
      }
      datesContainer.appendChild(li);
    }

    // 이번달 날짜
    for (let d = 1; d <= daysInMonth; d++) {
      const li = document.createElement('li');
      li.textContent = d.toString();
      if (
        d === now.getDate() &&
        month === now.getMonth() &&
        year === now.getFullYear()
      ) {
        li.classList.add('today');
      }
      if (new Date(year, month, d).getDay() === 0) {
        li.classList.add('sun');
      }
      datesContainer.appendChild(li);
    }

    // 다음달 머리 (6주 그리드 맞추기)
    const totalCells = 42;
    const usedCells = firstDayIdx + daysInMonth;
    const nextMonth = month === 11 ? 0 : month + 1;
    const nextYear = month === 11 ? year + 1 : year;
    for (let i = 1; usedCells + i <= totalCells; i++) {
      const li = document.createElement('li');
      li.className = 'other-month';
      li.textContent = i.toString();
      if (new Date(nextYear, nextMonth, i).getDay() === 0) {
        li.classList.add('sun');
      }
      datesContainer.appendChild(li);
    }

    // 초기에도 선택된 날짜(오늘)로 타이틀 갱신
    updateMealSummaryTitle(year, month, selectedDay);
  }

  // 날짜 클릭 이벤트 (선택 및 요약업데이트)
  datesContainer.addEventListener('click', (e: MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'LI' && !target.classList.contains('other-month')) {
      const li = target as HTMLLIElement;
      const prev = datesContainer.querySelector('li.today');
      if (prev) {
        prev.classList.remove('today');
      }
      li.classList.add('today');

      // TODO: AWS 호출로 클릭한 날짜의 식단 가져오기

      selectedDay = parseInt(li.textContent || '0', 10);
      updateMealSummaryTitle(year, month, selectedDay);
    }
  });

  // 이전/다음 달 네비게이션
  prevBtn.addEventListener('click', (): void => {
    month--;
    if (month < 0) { month = 11; year--; }
    renderCalendar();
  });

  nextBtn.addEventListener('click', (): void => {
    month++;
    if (month > 11) { month = 0; year++; }
    renderCalendar();
  });

  // 최초 렌더링
  renderCalendar();
});
