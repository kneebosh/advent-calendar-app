'use client';

import { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { format, subDays, isSameDay } from 'date-fns';

// Supabaseクライアントの初期化（環境変数は適宜設定してください）
const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

interface Calendar {
  id: string;
  title: string;
  target_date: string;
  duration_days: number;
}

interface Slot {
  id: string;
  date: string;
  day_number: number;
  user_name: string | null;
  article_url: string | null;
  comment: string | null;
  is_reserved: boolean;
}

export default function CalendarPage({ params }: { params: { id: string } }) {
  const [calendar, setCalendar] = useState<Calendar | null>(null);
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loading, setLoading] = useState(true);

  // 予約ポップアップ用の状態管理
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [userName, setUserName] = useState('');
  const [articleUrl, setArticleUrl] = useState('');
  const [comment, setComment] = useState('');

  useEffect(() => {
    fetchCalendarData();
  }, [params.id]);

  // データの取得、および初期枠の生成
  const fetchCalendarData = async () => {
    try {
      // 1. カレンダー情報の取得
      const { data: calData, error: calError } = await supabase
        .from('calendars')
        .select('*')
        .eq('id', params.id)
        .single();

      if (calError || !calData) throw calError;
      setCalendar(calData);

      // 2. 既存の枠（スロット）を取得
      const { data: slotData, error: slotError } = await supabase
        .from('calendar_slots')
        .select('*')
        .eq('calendar_id', params.id)
        .order('day_number', { ascending: true });

      if (slotError) throw slotError;

      // 3. 枠が未生成の場合、ターゲット日から逆算してメモリ上で生成
      if (slotData.length === 0) {
        const generatedSlots: Partial<Slot>[] = [];
        const targetDate = new Date(calData.target_date);
        
        // 例: 25日間の企画なら、前日までの24日間＋当日分を計算
        for (let i = calData.duration_days - 1; i >= 0; i--) {
          const slotDate = subDays(targetDate, i);
          generatedSlots.push({
            date: format(slotDate, 'yyyy-MM-dd'),
            day_number: calData.duration_days - i,
            is_reserved: false,
          });
        }
        setSlots(generatedSlots as Slot[]);
      } else {
        setSlots(slotData);
      }
    } catch (error) {
      console.error('Error fetching calendar:', error);
    } finally {
      setLoading(false);
    }
  };

  // 枠の予約処理
  const handleReserve = async () => {
    if (!selectedSlot || !calendar) return;

    const payload = {
      calendar_id: calendar.id,
      date: selectedSlot.date,
      day_number: selectedSlot.day_number,
      user_name: userName,
      article_url: articleUrl,
      comment: comment,
      is_reserved: true,
    };

    // アップサート（挿入または更新）処理
    const { error } = await supabase
      .from('calendar_slots')
      .upsert(payload, { onConflict: 'calendar_id,date' });

    if (error) {
      alert('予約に失敗しました。');
      console.error(error);
    } else {
      alert('登録しました！');
      setSelectedSlot(null);
      fetchCalendarData();
    }
  };

  if (loading) return <div className="p-8 text-center">読み込み中...</div>;
  if (!calendar) return <div className="p-8 text-center">カレンダーが見つかりません。</div>;

  return (
    <div className="max-w-4xl mx-auto p-6">
      <header className="mb-8 text-center">
        <h1 className="text-3xl font-bold mb-2">{calendar.title}</h1>
        <p className="text-gray-600">
          ゴール: {calendar.target_date} （全 {calendar.duration_days} 日間）
        </p>
      </header>

      {/* カレンダーグリッド表示 */}
      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-4">
        {slots.map((slot) => (
          <div
            key={slot.day_number}
            className={`border rounded-lg p-4 flex flex-col justify-between min-h-[120px] transition-all ${
              slot.is_reserved ? 'bg-green-50 border-green-200' : 'bg-white hover:border-blue-400'
            }`}
          >
            <div>
              <span className="text-sm font-semibold text-gray-500">Day {slot.day_number}</span>
              <span className="text-xs text-gray-400 block">{format(new Date(slot.date), 'MM/dd')}</span>
            </div>

            <div className="mt-2">
              {slot.is_reserved ? (
                <div>
                  <p className="font-medium text-sm truncate">{slot.user_name}</p>
                  {slot.article_url ? (
                    <a
                      href={slot.article_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-xs text-blue-600 hover:underline block mt-1 truncate"
                    >
                      記事を読む ↗
                    </a>
                  ) : (
                    <span className="text-xs text-gray-400 block mt-1">URL未登録</span>
                  )}
                </div>
              ) : (
                <button
                  onClick={() => {
                    setSelectedSlot(slot);
                    setUserName(slot.user_name || '');
                    setArticleUrl(slot.article_url || '');
                    setComment(slot.comment || '');
                  }}
                  className="w-full text-xs py-1 bg-gray-100 hover:bg-blue-500 hover:text-white rounded transition"
                >
                  登録・編集
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* 登録・編集用モーダルウィンドウ */}
      {selectedSlot && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-lg p-6 max-w-md w-full">
            <h3 className="text-lg font-bold mb-4">Day {selectedSlot.day_number} ({selectedSlot.date}) の登録</h3>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-bold block mb-1">参加者名 *</label>
                <input
                  type="text"
                  className="w-full border rounded p-2 text-sm"
                  value={userName}
                  onChange={(e) => setUserName(e.target.value)}
                  placeholder="お名前またはハンドルネーム"
                />
              </div>
              <div>
                <label className="text-xs font-bold block mb-1">記事のURL</label>
                <input
                  type="url"
                  className="w-full border rounded p-2 text-sm"
                  value={articleUrl}
                  onChange={(e) => setArticleUrl(e.target.value)}
                  placeholder="https://..."
                />
              </div>
              <div>
                <label className="text-xs font-bold block mb-1">ひと言コメント</label>
                <input
                  type="text"
                  className="w-full border rounded p-2 text-sm"
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="意気込みやテーマなど"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end space-x-2">
              <button
                onClick={() => setSelectedSlot(null)}
                className="px-4 py-2 text-sm bg-gray-100 rounded hover:bg-gray-200"
              >
                キャンセル
              </button>
              <button
                onClick={handleReserve}
                disabled={!userName}
                className="px-4 py-2 text-sm bg-blue-600 text-white rounded hover:bg-blue-700 disabled:bg-gray-300"
              >
                保存する
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
