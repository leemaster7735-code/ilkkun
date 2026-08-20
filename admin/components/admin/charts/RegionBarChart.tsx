
import React, { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, LabelList } from 'recharts';
import { MapPin } from 'lucide-react';
import SafeResponsiveContainer from './SafeResponsiveContainer';

interface RegionData {
    name: string;
    value: number; // Total Count
    today?: number; // Today's New Count
}

interface RegionBarChartProps {
    data: RegionData[];
}

const RegionBarChart: React.FC<RegionBarChartProps> = ({ data }) => {
    // Process data to separate 'Existing' and 'Today' for stacking
    const processedData = useMemo(() => {
        return data.map(item => ({
            name: item.name,
            total: item.value,
            today: item.today || 0,
            existing: item.value - (item.today || 0) // Stack bottom part
        }));
    }, [data]);

    return (
        <div className="bg-slate-900/50 p-6 rounded-2xl border border-white/5 shadow-xl backdrop-blur-sm h-full flex flex-col">
            <div className="flex justify-between items-center mb-6">
                <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <MapPin size={20} className="text-cyan-400"/> 지역별 가입자 수 (전국)
                </h3>
                <div className="flex items-center gap-3 text-[10px] font-bold">
                    <div className="flex items-center gap-1.5">
                        <div className="w-2.5 h-2.5 rounded bg-cyan-500"></div>
                        <span className="text-white/60">기존</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <div className="w-2.5 h-2.5 rounded bg-rose-500"></div>
                        <span className="text-white/60">금일 신규</span>
                    </div>
                </div>
            </div>

            <div className="flex-1 w-full min-h-[300px]">
                <SafeResponsiveContainer className="w-full h-full" width="100%" height="100%" minWidth={0} minHeight={1}>
                    <BarChart data={processedData} margin={{ top: 20, right: 10, left: -20, bottom: 0 }}>
                        <defs>
                            <linearGradient id="colorExisting" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#06b6d4" stopOpacity={1}/>
                                <stop offset="100%" stopColor="#3b82f6" stopOpacity={0.8}/>
                            </linearGradient>
                            <linearGradient id="colorToday" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#f43f5e" stopOpacity={1}/>
                                <stop offset="100%" stopColor="#be123c" stopOpacity={0.8}/>
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                        <XAxis 
                            dataKey="name" 
                            stroke="#ffffff60" 
                            fontSize={12} 
                            tickLine={false} 
                            axisLine={false} 
                            dy={10}
                        />
                        <YAxis 
                            stroke="#ffffff60" 
                            fontSize={12} 
                            tickLine={false} 
                            axisLine={false} 
                        />
                        <Tooltip 
                            contentStyle={{ 
                                backgroundColor: '#0f172a', 
                                borderColor: 'rgba(255,255,255,0.1)', 
                                borderRadius: '12px',
                                boxShadow: '0 10px 20px rgba(0,0,0,0.5)',
                                color: '#fff' 
                            }}
                            cursor={{ fill: 'rgba(255,255,255,0.05)' }}
                            formatter={(value: number, name: string) => {
                                const label = name === 'existing' ? '기존 가입자' : '금일 신규';
                                return [`${value.toLocaleString()}명`, label];
                            }}
                            labelStyle={{ color: '#94a3b8', marginBottom: '0.5rem' }}
                        />
                        
                        {/* Base Bar (Existing Users) */}
                        <Bar 
                            dataKey="existing" 
                            stackId="a" 
                            fill="url(#colorExisting)" 
                            name="existing"
                            radius={[0, 0, 0, 0]}
                            barSize={28}
                        />
                        
                        {/* Top Bar (Today's New) */}
                        <Bar 
                            dataKey="today" 
                            stackId="a" 
                            fill="url(#colorToday)" 
                            name="today"
                            radius={[4, 4, 0, 0]}
                            barSize={28}
                        >
                            {/* Total Count Label on Top */}
                            <LabelList 
                                dataKey="total" 
                                position="top" 
                                fill="#ffffff" 
                                fontSize={10} 
                                fontWeight="bold"
                                formatter={(val: number) => val.toLocaleString()}
                            />
                        </Bar>
                    </BarChart>
                </SafeResponsiveContainer>
            </div>
            
            {/* Summary Text */}
            <div className="mt-4 flex gap-4 overflow-x-auto pb-2 scrollbar-hide border-t border-white/5 pt-4">
                {processedData.slice(0, 6).map((item, idx) => (
                    <div key={idx} className="flex flex-col items-center min-w-[60px]">
                        <span className="text-[10px] text-white/40 mb-1">{item.name}</span>
                        <div className="flex flex-col items-center leading-none">
                            <span className="text-sm font-bold text-white">{item.total.toLocaleString()}</span>
                            {item.today > 0 && (
                                <span className="text-[9px] text-rose-400 font-bold">+{item.today}</span>
                            )}
                        </div>
                    </div>
                ))}
                <div className="flex flex-col items-center min-w-[60px] justify-center">
                    <span className="text-[10px] text-white/40">...</span>
                </div>
            </div>
        </div>
    );
};

export default RegionBarChart;
