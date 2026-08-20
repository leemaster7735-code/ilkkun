import React from 'react';
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip } from 'recharts';
import { BarChart3 } from 'lucide-react';
import { ChartDataItem } from '../types';
import SafeResponsiveContainer from './SafeResponsiveContainer';

interface DashboardAreaChartProps {
    data: ChartDataItem[];
}

const DashboardAreaChart: React.FC<DashboardAreaChartProps> = ({ data }) => {
    return (
        <div className="bg-slate-900/50 p-6 rounded-2xl border border-white/5 shadow-xl backdrop-blur-sm h-full">
            <h3 className="text-lg font-bold text-white mb-6 flex items-center gap-2">
                <BarChart3 size={20} className="text-cyan-400"/> 시간대별 트래픽
            </h3>
            <div className="h-64 w-full">
                <SafeResponsiveContainer className="w-full h-full" width="100%" height="100%" minWidth={0} minHeight={1}>
                    <AreaChart data={data}>
                        <defs>
                            <linearGradient id="colorUsers" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.8}/>
                                <stop offset="95%" stopColor="#06b6d4" stopOpacity={0}/>
                            </linearGradient>
                            <linearGradient id="colorMatches" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="5%" stopColor="#8b5cf6" stopOpacity={0.8}/>
                                <stop offset="95%" stopColor="#8b5cf6" stopOpacity={0}/>
                            </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#ffffff10" vertical={false} />
                        <XAxis dataKey="name" stroke="#ffffff50" fontSize={12} tickLine={false} axisLine={false} />
                        <YAxis stroke="#ffffff50" fontSize={12} tickLine={false} axisLine={false} />
                        <Tooltip 
                            contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', color: '#fff', borderRadius: '12px' }}
                            itemStyle={{ color: '#fff' }}
                        />
                        <Area type="monotone" dataKey="users" stroke="#06b6d4" strokeWidth={3} fillOpacity={1} fill="url(#colorUsers)" />
                        <Area type="monotone" dataKey="matches" stroke="#8b5cf6" strokeWidth={3} fillOpacity={1} fill="url(#colorMatches)" />
                    </AreaChart>
                </SafeResponsiveContainer>
            </div>
        </div>
    );
};

export default DashboardAreaChart;
