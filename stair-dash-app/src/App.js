import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, signInWithCustomToken } from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  addDoc, 
  onSnapshot, 
  query, 
  serverTimestamp 
} from 'firebase/firestore';
import { 
  ScatterChart, 
  Scatter, 
  XAxis, 
  YAxis, 
  ZAxis,
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer,
  Cell
} from 'recharts';
import { Timer, Trophy, BarChart2, PlusCircle, History, Clock, Users, Zap } from 'lucide-react';

// --- Firebase Configuration ---
const firebaseConfig = JSON.parse(__firebase_config);
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'stair-dash-tracker';

export default function App() {
  const [user, setUser] = useState(null);
  const [records, setRecords] = useState([]);
  const [view, setView] = useState('input'); // 'input', 'ranking', 'stats'
  const [formData, setFormData] = useState({
    name: localStorage.getItem('dash_user_name') || '',
    practiceCount: 1, // Changed from lapNumber
    minutes: '',
    seconds: ''
  });
  const [loading, setLoading] = useState(true);

  // RULE 3: Auth Before Queries
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error("Auth initialization failed:", err);
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (u) => {
      if (u) {
        setUser(u);
      }
    });
    return () => unsubscribe();
  }, []);

  // RULE 1 & 3: Guard Firestore operations with user check
  useEffect(() => {
    if (!user) return;

    const recordsCol = collection(db, 'artifacts', appId, 'public', 'data', 'records');
    
    const unsubscribe = onSnapshot(recordsCol, (snapshot) => {
      const data = snapshot.docs.map(doc => {
        const d = doc.data();
        const totalSeconds = (Number(d.minutes || 0) * 60) + Number(d.seconds || 0);
        return {
          id: doc.id,
          ...d,
          totalSeconds
        };
      });
      
      const sortedData = data.sort((a, b) => {
        const timeA = a.createdAt?.seconds || 0;
        const timeB = b.createdAt?.seconds || 0;
        return timeB - timeA;
      });

      setRecords(sortedData);
      setLoading(false);
    }, (err) => {
      console.error("Firestore access error:", err);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!user || !formData.name || (formData.minutes === '' && formData.seconds === '')) return;

    localStorage.setItem('dash_user_name', formData.name);

    const newRecord = {
      name: formData.name,
      practiceCount: parseInt(formData.practiceCount), // Changed field name
      minutes: parseInt(formData.minutes || 0),
      seconds: parseInt(formData.seconds || 0),
      createdAt: serverTimestamp(),
      userId: user.uid
    };

    try {
      const recordsCol = collection(db, 'artifacts', appId, 'public', 'data', 'records');
      await addDoc(recordsCol, newRecord);
      setFormData(prev => ({ ...prev, minutes: '', seconds: '' }));
    } catch (err) {
      console.error("Save error:", err);
    }
  };

  // Ranking logic (Top 10 overall)
  const rankingData = useMemo(() => {
    const bestTimes = {};
    records.forEach(r => {
      const key = r.name;
      if (!bestTimes[key] || r.totalSeconds < bestTimes[key].totalSeconds) {
        bestTimes[key] = r;
      }
    });
    return Object.values(bestTimes).sort((a, b) => a.totalSeconds - b.totalSeconds).slice(0, 10);
  }, [records]);

  // ALL Members Scatter Chart Data
  const scatterData = useMemo(() => {
    return records.map(r => ({
      practice: r.practiceCount,
      time: r.totalSeconds,
      name: r.name
    }));
  }, [records]);

  // Grouped stats by practice count
  const practiceStats = useMemo(() => {
    const groups = {};
    records.forEach(r => {
      if (!groups[r.practiceCount]) {
        groups[r.practiceCount] = { times: [] };
      }
      groups[r.practiceCount].times.push(r.totalSeconds);
    });

    return Object.keys(groups).map(count => {
      const times = groups[count].times;
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      const fastest = Math.min(...times);
      return {
        count: parseInt(count),
        avg,
        fastest
      };
    }).sort((a, b) => a.count - b.count);
  }, [records]);

  const formatDisplayTime = (totalSec) => {
    const m = Math.floor(totalSec / 60);
    const s = Math.floor(totalSec % 60);
    if (m > 0) {
      return `${m}:${s.toString().padStart(2, '0')}`;
    }
    return `${s}秒`;
  };

  const COLORS = ['#4f46e5', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans pb-20">
      <header className="bg-indigo-600 text-white p-6 shadow-lg rounded-b-3xl mb-6 text-center">
        <h1 className="text-2xl font-bold flex justify-center items-center gap-2">
          <Timer className="w-8 h-8" />
          階段ダッシュ記録ポータル
        </h1>
        <p className="text-indigo-100 text-sm mt-1">限界を超えろ！部員全員で競い合おう！</p>
      </header>

      <main className="max-w-md mx-auto px-4">
        {loading && !user ? (
          <div className="flex justify-center items-center h-64">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-600"></div>
          </div>
        ) : (
          <>
            <div className="flex bg-white rounded-xl shadow-sm p-1 mb-6 border border-slate-200">
              {['input', 'ranking', 'stats'].map((v) => (
                <button 
                  key={v}
                  onClick={() => setView(v)}
                  className={`flex-1 py-2 rounded-lg text-sm font-medium transition ${view === v ? 'bg-indigo-600 text-white shadow' : 'text-slate-500'}`}
                >
                  {v === 'input' ? '記録' : v === 'ranking' ? '順位' : '分析グラフ'}
                </button>
              ))}
            </div>

            {view === 'input' && (
              <div className="space-y-6">
                <form onSubmit={handleSubmit} className="bg-white p-6 rounded-2xl shadow-md border border-slate-100">
                  <h2 className="text-lg font-bold mb-4 flex items-center gap-2 text-indigo-700">
                    <PlusCircle className="w-5 h-5" /> 今回の練習を記録！
                  </h2>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase mb-1">名前</label>
                      <input 
                        required
                        type="text" 
                        value={formData.name}
                        onChange={(e) => setFormData({...formData, name: e.target.value})}
                        placeholder="例：タナカ"
                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-500 uppercase mb-1">第何回練習？</label>
                      <div className="flex items-center gap-2">
                        <span className="text-slate-400 font-bold">第</span>
                        <input 
                          type="number"
                          min="1"
                          value={formData.practiceCount}
                          onChange={(e) => setFormData({...formData, practiceCount: e.target.value})}
                          className="flex-1 p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-center font-bold"
                        />
                        <span className="text-slate-400 font-bold">回</span>
                      </div>
                    </div>
                    <div className="flex gap-4">
                      <div className="flex-1">
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1 text-center">分</label>
                        <input 
                          type="number" 
                          value={formData.minutes}
                          onChange={(e) => setFormData({...formData, minutes: e.target.value})}
                          placeholder="0"
                          className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-center text-xl font-bold"
                        />
                      </div>
                      <div className="flex-1">
                        <label className="block text-xs font-bold text-slate-500 uppercase mb-1 text-center">秒</label>
                        <input 
                          required
                          type="number" 
                          max="59"
                          value={formData.seconds}
                          onChange={(e) => setFormData({...formData, seconds: e.target.value})}
                          placeholder="00"
                          className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl focus:ring-2 focus:ring-indigo-500 outline-none text-center text-xl font-bold"
                        />
                      </div>
                    </div>
                    <button type="submit" className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-4 rounded-xl shadow-lg transition transform active:scale-95">
                      記録を送信する！
                    </button>
                  </div>
                </form>

                <div className="bg-white p-6 rounded-2xl shadow-md border border-slate-100">
                  <h2 className="text-lg font-bold mb-4 flex items-center gap-2">
                    <History className="w-5 h-5 text-indigo-500" /> 最新履歴
                  </h2>
                  <div className="space-y-3">
                    {records.slice(0, 5).map(r => (
                      <div key={r.id} className="flex justify-between items-center p-3 bg-slate-50 rounded-lg border border-slate-100">
                        <div>
                          <p className="font-bold text-sm">{r.name}</p>
                          <p className="text-xs text-slate-500">第{r.practiceCount}回練習</p>
                        </div>
                        <div className="text-right">
                          <p className="font-mono font-bold text-indigo-600">
                            {formatDisplayTime(r.totalSeconds)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {view === 'ranking' && (
              <div className="bg-white p-6 rounded-2xl shadow-md border border-slate-100">
                <h2 className="text-xl font-bold mb-6 flex items-center gap-2 text-amber-600">
                  <Trophy className="w-6 h-6" /> 歴代ベスト順位
                </h2>
                <div className="space-y-4">
                  {rankingData.map((r, i) => (
                    <div key={r.id} className="flex items-center gap-4 p-4 rounded-xl border border-slate-100 bg-gradient-to-r from-slate-50 to-white">
                      <div className={`w-10 h-10 flex items-center justify-center rounded-full font-black text-white shadow-sm ${
                        i === 0 ? 'bg-yellow-400 text-lg' : i === 1 ? 'bg-slate-300' : i === 2 ? 'bg-amber-500' : 'bg-slate-100 text-slate-500'
                      }`}>
                        {i + 1}
                      </div>
                      <div className="flex-1">
                        <p className="font-bold text-slate-800">{r.name}</p>
                        <p className="text-xs text-slate-500">第{r.practiceCount}回でのタイム</p>
                      </div>
                      <div className="text-xl font-mono font-black text-indigo-600">
                        {formatDisplayTime(r.totalSeconds)}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {view === 'stats' && (
              <div className="space-y-6">
                <div className="bg-white p-6 rounded-2xl shadow-md border border-slate-100">
                  <h2 className="text-lg font-bold mb-2 flex items-center gap-2 text-emerald-600">
                    <Users className="w-5 h-5" /> 全員の練習別タイム分布
                  </h2>
                  <p className="text-[10px] text-slate-400 mb-6 italic text-center">
                    横軸：練習回数（第◯回） | 縦軸：タイム（秒）
                  </p>
                  
                  <div className="h-80 w-full pr-4">
                    {scatterData.length > 0 ? (
                      <ResponsiveContainer width="100%" height="100%">
                        <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 10 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                          <XAxis 
                            type="number" 
                            dataKey="practice" 
                            name="練習回数" 
                            unit="回" 
                            domain={[1, 'dataMax']} 
                            ticks={Array.from({length: 10}, (_, i) => i + 1)}
                          />
                          <YAxis 
                            type="number" 
                            dataKey="time" 
                            name="タイム" 
                            unit="秒" 
                            domain={['auto', 'auto']}
                            tickFormatter={(tick) => formatDisplayTime(tick)}
                          />
                          <ZAxis range={[60, 400]} />
                          <Tooltip 
                            cursor={{ strokeDasharray: '3 3' }}
                            contentStyle={{ borderRadius: '12px', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                            formatter={(value, name) => {
                              if (name === 'タイム') return [formatDisplayTime(value), '記録'];
                              if (name === '練習回数') return [`第${value}回`, '練習'];
                              return [value, name];
                            }}
                            labelFormatter={() => ''}
                          />
                          <Scatter name="部員データ" data={scatterData}>
                            {scatterData.map((entry, index) => (
                              <Cell key={`cell-${index}`} fill={COLORS[entry.practice % COLORS.length]} />
                            ))}
                          </Scatter>
                        </ScatterChart>
                      </ResponsiveContainer>
                    ) : (
                      <div className="flex flex-col items-center justify-center h-full text-slate-400 text-sm italic">
                        <p>記録がたまるとここに推移が出るよ！</p>
                      </div>
                    )}
                  </div>
                </div>

                <div className="bg-white p-6 rounded-2xl shadow-md border border-slate-100">
                  <h2 className="text-lg font-bold mb-4 flex items-center gap-2 text-indigo-600">
                    <BarChart2 className="w-5 h-5" /> 回数別の平均と部内最速
                  </h2>
                  <div className="space-y-6">
                    {practiceStats.length > 0 ? practiceStats.map(stat => (
                      <div key={stat.count} className="space-y-2 border-b border-slate-50 pb-4 last:border-0">
                        <div className="flex justify-between items-center">
                          <span className="bg-slate-100 text-slate-600 px-3 py-1 rounded-full text-xs font-bold">第{stat.count}回 練習</span>
                          <div className="flex gap-4">
                            <div className="text-right">
                              <p className="text-[10px] text-slate-400 font-bold uppercase">部内最速</p>
                              <p className="text-sm font-black text-amber-500 flex items-center gap-1 justify-end">
                                <Zap size={14} className="fill-amber-500" /> {formatDisplayTime(stat.fastest)}
                              </p>
                            </div>
                            <div className="text-right border-l pl-4">
                              <p className="text-[10px] text-slate-400 font-bold uppercase">平均</p>
                              <p className="text-sm font-black text-indigo-600">{formatDisplayTime(stat.avg)}</p>
                            </div>
                          </div>
                        </div>
                        <div className="relative pt-1">
                          <div className="overflow-hidden h-2 text-xs flex rounded-full bg-slate-100">
                            {/* Fastest indicator line overlay could be added here if needed */}
                            <div 
                              style={{ width: `${Math.min(100, (stat.avg / 180) * 100)}%` }} 
                              className="shadow-none flex flex-col text-center whitespace-nowrap text-white justify-center bg-indigo-400 transition-all duration-1000"
                            ></div>
                          </div>
                        </div>
                      </div>
                    )) : (
                      <p className="text-center text-slate-400 text-sm py-4 italic">まだ練習データがありません！</p>
                    )}
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      <footer className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 px-6 py-3 flex justify-around items-center z-10 md:hidden">
        <button onClick={() => setView('input')} className={`p-2 rounded-full transition ${view === 'input' ? 'text-indigo-600' : 'text-slate-400'}`}>
          <PlusCircle size={28} />
        </button>
        <button onClick={() => setView('ranking')} className={`p-2 rounded-full transition ${view === 'ranking' ? 'text-indigo-600' : 'text-slate-400'}`}>
          <Trophy size={28} />
        </button>
        <button onClick={() => setView('stats')} className={`p-2 rounded-full transition ${view === 'stats' ? 'text-indigo-600' : 'text-slate-400'}`}>
          <BarChart2 size={28} />
        </button>
      </footer>
    </div>
  );
}